import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import type { DesiredState, GitCommitInfo, GitSourceStatus, SystemSnapshot } from "../../types/domain.js";
import { computeDiff, isStateSynced } from "../state/diffEngine.js";
import { ConflictError, type GitSyncStore } from "../state/GitSyncStore.js";
import type { SimulatorService } from "../simulator/simulatorService.js";
import { redactSecrets, runGit } from "./gitCommandRunner.js";
import { resolveSafeLocalRepoPath, validateBranchName, validateGitHubHttpsUrl } from "./gitConfig.js";
import { parseAndValidateGitConfig } from "./yamlValidator.js";

export interface GitServiceOptions {
  appRootDir: string;
  repoPath?: string | undefined;
  repoUrl?: string | undefined;
  branch?: string | undefined;
  githubToken?: string | undefined;
  managedCloneDir?: string | undefined;
}

const LOG_SEP = "\x1f";
const MAX_COMMITS = 50;

export class GitService {
  private readonly store: GitSyncStore;
  private readonly simulator: SimulatorService;
  private readonly appRootDir: string;
  private readonly rawRepoPath: string | undefined;
  private readonly rawRepoUrl: string | undefined;
  private readonly branch: string;
  private readonly githubToken: string | undefined;
  private readonly managedCloneDir: string;
  private polling = false;
  private lastProcessedSha: string | null = null;
  private pollTimer: NodeJS.Timeout | null = null;

  constructor(store: GitSyncStore, simulator: SimulatorService, options: GitServiceOptions) {
    this.store = store;
    this.simulator = simulator;
    this.appRootDir = path.resolve(options.appRootDir);
    this.rawRepoPath = options.repoPath?.trim() || undefined;
    this.rawRepoUrl = options.repoUrl?.trim() || undefined;
    this.branch = options.branch?.trim() ? validateBranchName(options.branch) : "main";
    this.githubToken = options.githubToken?.trim() || undefined;
    this.managedCloneDir = path.resolve(
      options.managedCloneDir ?? path.join(this.appRootDir, "backend", "data", "remote-repo")
    );
  }

  isConfigured(): boolean {
    return Boolean(this.rawRepoUrl || this.rawRepoPath);
  }

  getStatus(): GitSourceStatus {
    return this.store.getSnapshot().system.gitStatus;
  }

  /**
   * Loads and strictly validates a specific historical Git commit (used by Real Mode rollback).
   */
  async loadDesiredStateForCommit(shaOrShort: string): Promise<DesiredState> {
    if (!/^[0-9a-f]{7,40}$/i.test(shaOrShort.trim())) {
      throw new Error("commitSha must be a 7-40 character hexadecimal Git SHA.");
    }
    if (!this.isConfigured()) {
      throw new Error("No Git repository is configured.");
    }

    const source = await this.resolveRepository();
    const resolvedOut = await runGit(
      ["rev-parse", "--verify", `${shaOrShort.trim()}^{commit}`],
      { cwd: source.cwd, githubToken: this.githubToken }
    );
    const fullSha = resolvedOut.trim();
    if (!/^[0-9a-f]{40}$/i.test(fullSha)) {
      throw new Error(`Commit ${shaOrShort} could not be resolved in repository.`);
    }

    const gitsyncYaml = await runGit(["show", `${fullSha}:gitsync.yaml`], { cwd: source.cwd });
    const composeYaml = await runGit(["show", `${fullSha}:docker-compose.yml`], { cwd: source.cwd });
    const commits = await this.readCommits(source.cwd, fullSha);
    const commit: GitCommitInfo = commits[0] ?? {
      sha: fullSha,
      shortSha: fullSha.slice(0, 7),
      message: "(historical commit)",
      author: "unknown",
      timestamp: new Date().toISOString(),
      source: "git",
    };

    return parseAndValidateGitConfig({
      gitsyncYaml,
      composeYaml,
      repository: source.repository,
      branch: this.branch,
      commit,
    });
  }

  async unpinAndPoll(): Promise<SystemSnapshot> {
    this.store.mutate((draft) => {
      draft.snapshot.system.gitStatus.pinnedCommitSha = null;
      this.store.appendActivityInternal({
        category: "git",
        severity: "info",
        nodeId: "git-repo",
        message: `Released rollback pin. Resuming branch tracking on ${this.branch}.`,
      });
    });
    this.lastProcessedSha = null;
    return this.poll();
  }

  startPolling(intervalMs?: number): void {
    this.stopPolling();
    if (!this.isConfigured()) return;
    const ms = intervalMs ?? this.store.getSnapshot().controller.pollIntervalMs;
    this.pollTimer = setInterval(() => {
      if (this.polling) return;
      void this.poll().catch(() => undefined);
    }, ms);
    this.pollTimer.unref?.();
  }

  stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async poll(): Promise<SystemSnapshot> {
    if (!this.isConfigured()) {
      return this.updateStatus({
        configured: false,
        connected: false,
        sourceType: "none",
        repository: null,
        branch: null,
        latestSha: null,
        pinnedCommitSha: null,
        lastCheckedAt: new Date().toISOString(),
        lastUpdatedAt: null,
        hasUncommittedChanges: false,
        authConfigured: Boolean(this.githubToken),
        error: "No Git repository is configured. Set GITSYNC_REPO_PATH or GITSYNC_REPO_URL.",
      });
    }

    if (this.polling) {
      throw new ConflictError("A Git repository poll is already in progress.");
    }

    this.polling = true;
    const nowIso = new Date().toISOString();

    try {
      const source = await this.resolveRepository();
      const targetRef = source.ref;

      const shaOut = await runGit(["rev-parse", targetRef], {
        cwd: source.cwd,
        githubToken: this.githubToken,
      });
      const headSha = shaOut.trim();
      if (!/^[0-9a-f]{40}$/i.test(headSha)) {
        throw new Error(`Resolved invalid commit SHA for ${targetRef}.`);
      }

      const uncommitted =
        source.sourceType === "local"
          ? Boolean(
              (await runGit(["status", "--porcelain"], { cwd: source.cwd })).trim()
            )
          : false;

      const currentPin = this.store.getSnapshot().system.gitStatus.pinnedCommitSha;
      if (currentPin) {
        // Respect active rollback revision pin: refresh latestSha metadata without overriding desired.
        return this.updateStatus({
          configured: true,
          connected: true,
          sourceType: source.sourceType,
          repository: source.repository,
          branch: this.branch,
          latestSha: headSha,
          pinnedCommitSha: currentPin,
          lastCheckedAt: nowIso,
          lastUpdatedAt: this.store.getSnapshot().system.gitStatus.lastUpdatedAt ?? nowIso,
          hasUncommittedChanges: uncommitted,
          authConfigured: Boolean(this.githubToken),
          error: null,
        });
      }

      // Skip re-import when commit SHA is unchanged (no duplicate events/deploys).
      if (this.lastProcessedSha === headSha && this.store.getSnapshot().desired.source === "git") {
        return this.updateStatus({
          configured: true,
          connected: true,
          sourceType: source.sourceType,
          repository: source.repository,
          branch: this.branch,
          latestSha: headSha,
          pinnedCommitSha: null,
          lastCheckedAt: nowIso,
          lastUpdatedAt: this.store.getSnapshot().system.gitStatus.lastUpdatedAt ?? nowIso,
          hasUncommittedChanges: uncommitted,
          authConfigured: Boolean(this.githubToken),
          error: null,
        });
      }

      // Read configuration strictly from the committed revision (never uncommitted working tree).
      const gitsyncYaml = await runGit(["show", `${headSha}:gitsync.yaml`], { cwd: source.cwd });
      const composeYaml = await runGit(["show", `${headSha}:docker-compose.yml`], { cwd: source.cwd });
      const commits = await this.readCommits(source.cwd, targetRef);
      const headCommit = commits[0] ?? {
        sha: headSha,
        shortSha: headSha.slice(0, 7),
        message: "(no commit message)",
        author: "unknown",
        timestamp: nowIso,
        source: "git" as const,
      };

      // Validate strictly BEFORE mutating store (no partial updates on invalid YAML).
      const nextDesired = parseAndValidateGitConfig({
        gitsyncYaml,
        composeYaml,
        repository: source.repository,
        branch: this.branch,
        commit: headCommit,
      });

      this.lastProcessedSha = headSha;

      const updated = this.store.mutate((draft) => {
        draft.snapshot.desired = nextDesired;
        draft.snapshot.commits = commits;
        draft.commitConfigs[headCommit.sha] = structuredClone(nextDesired);

        draft.snapshot.system.gitConnected = true;
        draft.snapshot.system.repoConfigured = true;
        draft.snapshot.system.repoPathLabel =
          source.sourceType === "github"
            ? `https://github.com/${source.repository}`
            : `local:${source.repository}`;
        draft.snapshot.system.gitStatus = {
          configured: true,
          connected: true,
          sourceType: source.sourceType,
          repository: source.repository,
          branch: this.branch,
          latestSha: headSha,
          pinnedCommitSha: null,
          lastCheckedAt: nowIso,
          lastUpdatedAt: nowIso,
          hasUncommittedChanges: uncommitted,
          authConfigured: Boolean(this.githubToken),
          error: null,
        };

        const diff = computeDiff(nextDesired, draft.snapshot.actual);
        if (isStateSynced(diff)) {
          draft.snapshot.controller.syncStatus = "synced";
          draft.snapshot.controller.phase = "synced";
          draft.snapshot.controller.activeMessage =
            "Git repository is connected. Your simulated runtime matches Git.";
        } else {
          draft.snapshot.controller.syncStatus = "out_of_sync";
          draft.snapshot.controller.phase = "diffing";
          draft.snapshot.controller.activeMessage = `New changes found in Git (${headCommit.shortSha}). Simulated runtime is still on v${draft.snapshot.actual.appVersion}.`;
        }
        draft.snapshot.controller.lastCheckedAt = nowIso;
        draft.snapshot.controller.lastError = null;

        this.store.appendActivityInternal({
          category: "git",
          severity: "info",
          nodeId: "git-repo",
          message: `Loaded commit ${headCommit.shortSha} from ${source.sourceType === "github" ? "GitHub" : "local Git"} (${this.branch}): ${headCommit.message}`,
        });

        if (uncommitted) {
          this.store.appendActivityInternal({
            category: "git",
            severity: "warning",
            nodeId: "git-repo",
            message: "Uncommitted changes detected in local repo — GitSync reads committed revisions only.",
          });
        }
      });

      if (updated.controller.autoSync && updated.diff.length > 0 && !updated.controller.isBusy) {
        void this.simulator.reconcile("auto").catch(() => undefined);
      }

      return updated;
    } catch (err) {
      const safeMessage = redactSecrets(
        err instanceof Error ? err.message : "Failed to poll Git repository.",
        [this.githubToken]
      );
      return this.store.mutate((draft) => {
        draft.snapshot.system.gitConnected = false;
        draft.snapshot.system.gitStatus = {
          ...draft.snapshot.system.gitStatus,
          configured: true,
          connected: false,
          sourceType: this.rawRepoUrl ? "github" : "local",
          branch: this.branch,
          lastCheckedAt: nowIso,
          authConfigured: Boolean(this.githubToken),
          error: safeMessage,
        };
        draft.snapshot.controller.lastCheckedAt = nowIso;
        draft.snapshot.controller.lastError = safeMessage;
        this.store.appendActivityInternal({
          category: "error",
          severity: "error",
          nodeId: "git-repo",
          message: `Git poll failed: ${safeMessage}`,
        });
      });
    } finally {
      this.polling = false;
    }
  }

  private async resolveRepository(): Promise<{
    cwd: string;
    ref: string;
    repository: string;
    sourceType: "local" | "github";
  }> {
    if (this.rawRepoUrl) {
      const validated = validateGitHubHttpsUrl(this.rawRepoUrl);
      if (!existsSync(path.join(this.managedCloneDir, ".git"))) {
        mkdirSync(path.dirname(this.managedCloneDir), { recursive: true });
        await runGit(
          ["clone", "--no-checkout", "--branch", this.branch, validated.normalizedUrl, this.managedCloneDir],
          { cwd: path.dirname(this.managedCloneDir), githubToken: this.githubToken }
        );
      } else {
        await runGit(["fetch", "origin", this.branch], {
          cwd: this.managedCloneDir,
          githubToken: this.githubToken,
        });
      }
      return {
        cwd: this.managedCloneDir,
        ref: `origin/${this.branch}`,
        repository: validated.repoName,
        sourceType: "github",
      };
    }

    const cwd = resolveSafeLocalRepoPath(this.rawRepoPath!, this.appRootDir);
    await runGit(["check-ref-format", "--branch", this.branch], { cwd });
    return {
      cwd,
      ref: `refs/heads/${this.branch}`,
      repository: path.basename(cwd),
      sourceType: "local",
    };
  }

  private async readCommits(cwd: string, ref: string): Promise<GitCommitInfo[]> {
    const out = await runGit(
      ["log", ref, `-n`, String(MAX_COMMITS), `--pretty=format:%H${LOG_SEP}%h${LOG_SEP}%an${LOG_SEP}%aI${LOG_SEP}%s`],
      { cwd }
    );
    return out
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [sha = "", shortSha = "", author = "unknown", timestamp = "", ...rest] = line.split(LOG_SEP);
        return {
          sha,
          shortSha,
          author,
          timestamp,
          message: rest.join(LOG_SEP) || "(no message)",
          source: "git" as const,
        };
      });
  }

  private updateStatus(next: GitSourceStatus): SystemSnapshot {
    return this.store.mutate((draft) => {
      draft.snapshot.system.gitConnected = next.connected;
      draft.snapshot.system.repoConfigured = next.configured;
      draft.snapshot.system.gitStatus = next;
    });
  }
}

import type { SystemSnapshot } from "../../types/domain.js";
import type { GitService } from "../git/gitService.js";
import type { GitSyncStore } from "../state/GitSyncStore.js";
import type { DockerService } from "./dockerService.js";

export class RealModeError extends Error {
  readonly code = "MODE_ERROR" as const;
}

export class RealReconciler {
  private readonly store: GitSyncStore;
  private readonly docker: DockerService;
  private readonly git: GitService;

  constructor(store: GitSyncStore, docker: DockerService, git: GitService) {
    this.store = store;
    this.docker = docker;
    this.git = git;
  }

  async enableRealMode(): Promise<SystemSnapshot> {
    const snap = this.store.getSnapshot();
    if (!snap.system.gitStatus.configured) {
      throw new RealModeError("Git repository is not configured. Set GITSYNC_REPO_PATH or GITSYNC_REPO_URL.");
    }
    if (!snap.system.gitStatus.connected || snap.desired.source !== "git") {
      throw new RealModeError("Poll a valid committed Git repository before enabling Real Mode.");
    }
    const avail = await this.docker.checkAvailability();
    if (!avail.available) {
      throw new RealModeError(`Docker is unavailable: ${avail.reason ?? "daemon unreachable"}`);
    }

    const observed = await this.docker.inspectRuntime(snap.desired);
    const appObs = observed.services.find((s) => s.role === "app");
    const matches =
      !observed.driftDetected &&
      appObs?.containerStatus === "running" &&
      appObs.health === "healthy" &&
      appObs.version === snap.desired.appVersion;

    return this.store.mutate((draft) => {
      draft.snapshot.controller.mode = "real";
      draft.snapshot.system.dockerConnected = true;
      draft.snapshot.actual = observed;
      draft.snapshot.controller.lastError = null;
      draft.snapshot.controller.phase = matches ? "synced" : "diffing";
      draft.snapshot.controller.syncStatus = matches ? "synced" : "out_of_sync";
      draft.snapshot.controller.activeMessage = matches
        ? "Your Docker application is running the latest Git version."
        : `Git has v${draft.snapshot.desired.appVersion}. Docker needs reconciliation.`;
      this.store.appendActivityInternal({
        category: "system",
        severity: "info",
        nodeId: "docker-runtime",
        message: "Switched to Real Deployment Mode (Live Git · Real Docker).",
      });
    });
  }

  switchToSimulationMode(): SystemSnapshot {
    return this.store.mutate((draft) => {
      const nowIso = new Date().toISOString();
      draft.snapshot.controller.mode = "simulation";
      draft.snapshot.system.dockerConnected = false;
      draft.snapshot.actual = {
        source: "simulated",
        observedAt: nowIso,
        appVersion: draft.snapshot.actual.appVersion,
        configHash: draft.snapshot.actual.configHash,
        services: draft.snapshot.desired.services.map((s) => ({
          ...s,
          version: draft.snapshot.actual.appVersion,
          env: { ...s.env },
          containerStatus: "running",
          health: "healthy",
        })),
        dockerAvailable: false,
        driftDetected: false,
        driftReasons: [],
      };
      draft.snapshot.controller.lastError = null;
      draft.snapshot.controller.activeMessage =
        "Switched to Simulation Mode. Docker commands are disabled.";
      this.store.appendActivityInternal({
        category: "system",
        severity: "info",
        nodeId: "controller",
        message: "Switched to Simulation Mode.",
      });
    });
  }

  async inspect(): Promise<SystemSnapshot> {
    const snap = this.store.getSnapshot();
    if (snap.controller.mode !== "real") {
      throw new RealModeError("Docker inspection is only available in Real Deployment Mode.");
    }
    const observed = await this.docker.inspectRuntime(snap.desired);
    return this.store.mutate((draft) => {
      draft.snapshot.actual = observed;
      draft.snapshot.system.dockerConnected = observed.dockerAvailable;
      if (observed.driftDetected) {
        draft.snapshot.controller.syncStatus = "out_of_sync";
        draft.snapshot.controller.phase = "diffing";
        draft.snapshot.controller.activeMessage =
          observed.driftReasons[0] ?? "Docker runtime differs from Git.";
      } else {
        draft.snapshot.controller.syncStatus = "synced";
        draft.snapshot.controller.phase = "synced";
        draft.snapshot.controller.activeMessage =
          "Your Docker application is running the latest Git version.";
      }
    });
  }

  async reconcile(trigger: "manual" | "auto" = "manual"): Promise<SystemSnapshot> {
    return this.store.runExclusive(async () => {
      const started = Date.now();
      const before = this.store.getSnapshot();
      if (before.controller.mode !== "real") {
        throw new RealModeError("Real Docker reconcile requires Real Mode.");
      }
      if (before.desired.source !== "git") {
        throw new RealModeError("Desired State must come from a valid Git repository.");
      }

      const fromVersion = before.actual.appVersion;
      const toVersion = before.desired.appVersion;
      const commitSha = before.desired.commit.shortSha;

      this.store.mutate((draft) => {
        draft.snapshot.controller.phase = "detecting";
        draft.snapshot.controller.syncStatus = "syncing";
        draft.snapshot.controller.lastCheckedAt = new Date().toISOString();
        draft.snapshot.controller.lastError = null;
        draft.snapshot.controller.activeMessage = "Checking Docker runtime against Git...";
        this.store.appendActivityInternal({
          category: "reconcile",
          severity: "info",
          nodeId: "controller",
          message: `Docker reconciliation started (${trigger}) for commit ${commitSha}.`,
        });
      });

      const preObserved = await this.docker.inspectRuntime(before.desired);
      const preApp = preObserved.services.find((s) => s.role === "app");
      const alreadySynced =
        !preObserved.driftDetected &&
        preApp?.containerStatus === "running" &&
        preApp.health === "healthy" &&
        preApp.version === toVersion;

      if (alreadySynced) {
        return this.store.mutate((draft) => {
          const nowIso = new Date().toISOString();
          draft.snapshot.actual = preObserved;
          draft.snapshot.controller.phase = "synced";
          draft.snapshot.controller.syncStatus = "synced";
          draft.snapshot.controller.lastReconciledAt = nowIso;
          draft.snapshot.controller.activeMessage =
            "Your Docker application is running the latest Git version.";
          this.store.appendDeploymentInternal({
            trigger,
            commitSha,
            fromVersion: preObserved.appVersion,
            toVersion,
            status: "skipped",
            durationMs: Date.now() - started,
            summary: "Docker runtime already matches Git (no-op guard).",
          });
          this.store.appendActivityInternal({
            category: "reconcile",
            severity: "success",
            nodeId: "reconciler",
            message: "No changes detected in Docker runtime (no-op).",
          });
        });
      }

      this.store.mutate((draft) => {
        draft.snapshot.actual = preObserved;
        draft.snapshot.controller.phase = "deploying";
        draft.snapshot.controller.syncStatus = "syncing";
        draft.snapshot.controller.activeMessage = `Deploying v${toVersion} via Docker Compose...`;
        this.store.appendActivityInternal({
          category: "deploy",
          severity: "info",
          nodeId: "deployer",
          message: `Docker Compose deployment started for v${toVersion} (${commitSha}).`,
        });
      });

      try {
        const postObserved = await this.docker.deploy(before.desired);
        const postApp = postObserved.services.find((s) => s.role === "app");
        const verified =
          !postObserved.driftDetected &&
          postApp?.containerStatus === "running" &&
          postApp.health === "healthy" &&
          postApp.version === toVersion;

        return this.store.mutate((draft) => {
          const nowIso = new Date().toISOString();
          draft.snapshot.actual = postObserved;
          draft.snapshot.system.dockerConnected = true;
          if (verified) {
            draft.snapshot.controller.phase = "synced";
            draft.snapshot.controller.syncStatus = "synced";
            draft.snapshot.controller.lastReconciledAt = nowIso;
            draft.snapshot.controller.lastError = null;
            draft.snapshot.controller.activeMessage =
              "Your Docker application is running the latest Git version.";
            this.store.appendDeploymentInternal({
              trigger,
              commitSha,
              fromVersion,
              toVersion,
              status: "succeeded",
              durationMs: Date.now() - started,
              summary: `Docker deployment verified: running v${toVersion} (${commitSha}).`,
            });
            this.store.appendActivityInternal({
              category: "deploy",
              severity: "success",
              nodeId: "docker-runtime",
              message: `Docker deployment succeeded and verified: v${toVersion}.`,
            });
          } else {
            const reason =
              postObserved.driftReasons[0] ??
              `Expected healthy v${toVersion}, observed v${postObserved.appVersion}.`;
            draft.snapshot.controller.phase = "failed";
            draft.snapshot.controller.syncStatus = "failed";
            draft.snapshot.controller.lastError = reason;
            draft.snapshot.controller.activeMessage = "Your Docker application could not start.";
            this.store.appendDeploymentInternal({
              trigger,
              commitSha,
              fromVersion,
              toVersion,
              status: "failed",
              durationMs: Date.now() - started,
              summary: `Docker deployment verification failed: ${reason}`,
              error: reason,
            });
            this.store.appendActivityInternal({
              category: "error",
              severity: "error",
              nodeId: "docker-runtime",
              message: reason,
            });
          }
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Docker deployment failed.";
        return this.store.mutate((draft) => {
          draft.snapshot.controller.phase = "failed";
          draft.snapshot.controller.syncStatus = "failed";
          draft.snapshot.controller.lastError = message;
          draft.snapshot.controller.activeMessage = "Your Docker application could not start.";
          this.store.appendDeploymentInternal({
            trigger,
            commitSha,
            fromVersion,
            toVersion,
            status: "failed",
            durationMs: Date.now() - started,
            summary: `Docker deployment failed: ${message}`,
            error: message,
          });
          this.store.appendActivityInternal({
            category: "error",
            severity: "error",
            nodeId: "deployer",
            message: `Docker deployment failed: ${message}`,
          });
        });
      }
    });
  }

  /**
   * Real-mode rollback using Option A (Git revision pinning).
   * Never calls simulator.rollback(). Verifies Docker runtime before reporting success.
   */
  async rollback(commitSha?: string): Promise<SystemSnapshot> {
    return this.store.runExclusive(async () => {
      const started = Date.now();
      const before = this.store.getSnapshot();
      if (before.controller.mode !== "real") {
        throw new RealModeError("Real Docker rollback requires Real Deployment Mode.");
      }
      if (before.desired.source !== "git") {
        throw new RealModeError("Desired State must come from a real Git repository.");
      }

      const avail = await this.docker.checkAvailability();
      if (!avail.available) {
        throw new RealModeError(`Docker is unavailable: ${avail.reason ?? "daemon unreachable"}`);
      }

      let targetSha = commitSha?.trim();
      if (targetSha !== undefined && !/^[0-9a-f]{7,40}$/i.test(targetSha)) {
        throw new RealModeError("Invalid rollback commitSha: expected 7-40 hexadecimal characters.");
      }

      if (!targetSha) {
        const previousGood = before.deployments.find(
          (d) => d.status === "succeeded" && d.commitSha !== before.desired.commit.shortSha
        );
        const fallbackCommit = before.commits.find(
          (c) => c.source === "git" && c.sha !== before.desired.commit.sha
        );
        targetSha = previousGood?.commitSha ?? fallbackCommit?.sha;
      }

      if (!targetSha) {
        throw new RealModeError("No previous known-good Git commit available for rollback.");
      }

      // Resolve and strictly validate historical Git commit BEFORE mutating state or Docker.
      const targetDesired = await this.git.loadDesiredStateForCommit(targetSha);
      const fromVersion = before.actual.appVersion;
      const toVersion = targetDesired.appVersion;
      const shortSha = targetDesired.commit.shortSha;

      this.store.mutate((draft) => {
        draft.snapshot.controller.phase = "rolling_back";
        draft.snapshot.controller.syncStatus = "syncing";
        draft.snapshot.controller.lastError = null;
        draft.snapshot.controller.activeMessage = `Rolling back Docker runtime to commit ${shortSha} (v${toVersion})...`;
        this.store.appendActivityInternal({
          category: "rollback",
          severity: "warning",
          nodeId: "deployer",
          message: `Real Docker rollback started to commit ${shortSha} (v${toVersion}).`,
        });
      });

      try {
        const postObserved = await this.docker.deploy(targetDesired);
        const postApp = postObserved.services.find((s) => s.role === "app");
        const verified =
          !postObserved.driftDetected &&
          postApp?.containerStatus === "running" &&
          postApp.health === "healthy" &&
          postApp.version === toVersion;

        return this.store.mutate((draft) => {
          const nowIso = new Date().toISOString();
          draft.snapshot.actual = postObserved;
          draft.snapshot.system.dockerConnected = true;

          if (verified) {
            draft.snapshot.desired = targetDesired;
            draft.commitConfigs[targetDesired.commit.sha] = structuredClone(targetDesired);
            draft.snapshot.system.gitStatus.pinnedCommitSha = targetDesired.commit.sha;
            draft.snapshot.controller.phase = "synced";
            draft.snapshot.controller.syncStatus = "synced";
            draft.snapshot.controller.lastReconciledAt = nowIso;
            draft.snapshot.controller.lastError = null;
            draft.snapshot.controller.activeMessage = `Pinned to historical commit ${shortSha} (v${toVersion}). Branch tracking paused until resumed.`;
            this.store.appendDeploymentInternal({
              trigger: "rollback",
              commitSha: shortSha,
              fromVersion,
              toVersion,
              status: "rolled_back",
              durationMs: Date.now() - started,
              summary: `Real Docker rollback verified and pinned to ${shortSha} (v${toVersion}).`,
            });
            this.store.appendActivityInternal({
              category: "rollback",
              severity: "success",
              nodeId: "docker-runtime",
              message: `Real Docker rollback succeeded: running v${toVersion}, pinned to ${shortSha}.`,
            });
          } else {
            const reason =
              postObserved.driftReasons[0] ??
              `Rollback verification failed: expected healthy v${toVersion}, observed v${postObserved.appVersion}.`;
            draft.snapshot.controller.phase = "failed";
            draft.snapshot.controller.syncStatus = "failed";
            draft.snapshot.controller.lastError = reason;
            draft.snapshot.controller.activeMessage = "The rollback could not be completed.";
            this.store.appendDeploymentInternal({
              trigger: "rollback",
              commitSha: shortSha,
              fromVersion,
              toVersion,
              status: "failed",
              durationMs: Date.now() - started,
              summary: `Real Docker rollback verification failed: ${reason}`,
              error: reason,
            });
            this.store.appendActivityInternal({
              category: "error",
              severity: "error",
              nodeId: "docker-runtime",
              message: reason,
            });
          }
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Real Docker rollback failed.";
        // Best-effort runtime re-inspection so partial Docker changes are reported truthfully.
        const fallbackObserved = await this.docker.inspectRuntime(before.desired).catch(() => null);
        return this.store.mutate((draft) => {
          if (fallbackObserved) {
            draft.snapshot.actual = fallbackObserved;
          }
          draft.snapshot.controller.phase = "failed";
          draft.snapshot.controller.syncStatus = "failed";
          draft.snapshot.controller.lastError = message;
          draft.snapshot.controller.activeMessage = "The rollback could not be completed.";
          this.store.appendDeploymentInternal({
            trigger: "rollback",
            commitSha: shortSha,
            fromVersion,
            toVersion,
            status: "failed",
            durationMs: Date.now() - started,
            summary: `Real Docker rollback failed: ${message}`,
            error: message,
          });
          this.store.appendActivityInternal({
            category: "error",
            severity: "error",
            nodeId: "deployer",
            message: `Real Docker rollback failed: ${message}`,
          });
        });
      }
    });
  }
}

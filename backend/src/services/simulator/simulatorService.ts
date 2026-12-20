import { randomUUID } from "node:crypto";
import type { DesiredState, SystemSnapshot } from "../../types/domain.js";
import { LIMITS } from "../../types/domain.js";
import { computeConfigHash, computeDiff, isStateSynced } from "../state/diffEngine.js";
import type { GitSyncStore } from "../state/GitSyncStore.js";
import { buildConfigFiles, makeSimulatedSha } from "./simulatorFixtures.js";

const SAFE_VERSION = /^[0-9a-zA-Z._-]{1,32}$/;
const SAFE_ENV_KEY = /^[A-Z_][A-Z0-9_]{0,63}$/;
const SAFE_SHA = /^[0-9a-f]{7,40}$/;

export class ValidationError extends Error {
  readonly code = "VALIDATION_ERROR" as const;
}

export interface CommitInput {
  version: string;
  replicas?: number;
  env?: Record<string, string>;
  message?: string;
}

export interface DriftInput {
  field: "version" | "replicas" | "status";
  value: string;
}

export interface SettingsInput {
  autoSync?: boolean;
  pollIntervalMs?: number;
  runtimeMonitorIntervalMs?: number;
  simulateNextFailure?: boolean;
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SimulatorService {
  private readonly store: GitSyncStore;
  private readonly stepDelayMs: number;
  private pollTimer: NodeJS.Timeout | null = null;
  private autoSyncEnabled: boolean;

  constructor(store: GitSyncStore, options?: { stepDelayMs?: number }) {
    this.store = store;
    this.stepDelayMs = options?.stepDelayMs ?? 300;
    this.autoSyncEnabled = store.getSnapshot().controller.autoSync;
  }

  commit(input: CommitInput): SystemSnapshot {
    if (!SAFE_VERSION.test(input.version)) {
      throw new ValidationError("Version must be 1-32 safe characters (letters, digits, ., _, -).");
    }
    const replicas = input.replicas ?? this.currentAppReplicas();
    if (!Number.isInteger(replicas) || replicas < 1 || replicas > 5) {
      throw new ValidationError("Replicas must be an integer between 1 and 5.");
    }

    const extraEnv: Record<string, string> = {};
    if (input.env !== undefined) {
      const entries = Object.entries(input.env);
      if (entries.length > 20) {
        throw new ValidationError("At most 20 environment variables are allowed.");
      }
      for (const [key, val] of entries) {
        if (!SAFE_ENV_KEY.test(key) || typeof val !== "string" || val.length > 256) {
          throw new ValidationError(`Invalid environment variable entry: ${key}`);
        }
        extraEnv[key] = val;
      }
    }

    const nowIso = new Date().toISOString();
    const sha = makeSimulatedSha(`${input.version}-${replicas}-${nowIso}-${randomUUID()}`);
    const shortSha = sha.slice(0, 7);
    const message = input.message?.trim() || `chore(release): update web-app to v${input.version}`;

    const snapshot = this.store.mutate((draft) => {
      const nextServices = draft.snapshot.desired.services.map((svc) => {
        if (svc.role !== "app") return svc;
        return {
          ...svc,
          image: `gitsync/sample-app:${input.version}`,
          version: input.version,
          replicas,
          env: {
            ...svc.env,
            ...extraEnv,
            APP_VERSION: input.version,
          },
        };
      });

      const commit = {
        sha,
        shortSha,
        message,
        author: "simulator@gitsync.local",
        timestamp: nowIso,
        source: "simulated" as const,
      };

      const nextDesired: DesiredState = {
        ...draft.snapshot.desired,
        commit,
        appVersion: input.version,
        configHash: computeConfigHash(nextServices),
        services: nextServices,
        rawConfigFiles: buildConfigFiles(
          nextServices,
          draft.snapshot.desired.branch,
          draft.snapshot.controller.pollIntervalMs
        ),
      };

      draft.snapshot.desired = nextDesired;
      this.store.appendCommitInternal(commit, nextDesired);

      const nextDiff = computeDiff(nextDesired, draft.snapshot.actual);
      if (isStateSynced(nextDiff)) {
        draft.snapshot.controller.syncStatus = "synced";
        draft.snapshot.controller.phase = "synced";
        draft.snapshot.controller.activeMessage = "Everything is running smoothly.";
      } else {
        draft.snapshot.controller.syncStatus = "out_of_sync";
        draft.snapshot.controller.phase = "diffing";
        draft.snapshot.controller.activeMessage = `Your application needs an update. Git has v${input.version}, while running app is on v${draft.snapshot.actual.appVersion}.`;
      }
      draft.snapshot.controller.lastError = null;
      this.store.appendActivityInternal({
        category: "git",
        severity: "info",
        nodeId: "git-repo",
        message: `Simulated commit ${shortSha}: ${message}`,
      });
    });

    if (snapshot.controller.autoSync && snapshot.diff.length > 0 && !snapshot.controller.isBusy) {
      void this.reconcile("auto").catch(() => undefined);
    }

    return snapshot;
  }

  async reconcile(trigger: "manual" | "auto" = "manual"): Promise<SystemSnapshot> {
    return this.store.runExclusive(async () => {
      const started = Date.now();
      const before = this.store.getSnapshot();
      const fromVersion = before.actual.appVersion;
      const toVersion = before.desired.appVersion;
      const commitSha = before.desired.commit.shortSha;

      this.store.mutate((draft) => {
        draft.snapshot.controller.phase = "detecting";
        draft.snapshot.controller.syncStatus = "syncing";
        draft.snapshot.controller.lastCheckedAt = new Date().toISOString();
        draft.snapshot.controller.lastError = null;
        draft.snapshot.controller.activeMessage = "Checking Git for the latest desired configuration...";
        this.store.appendActivityInternal({
          category: "reconcile",
          severity: "info",
          nodeId: "controller",
          message: `Reconciliation started (${trigger}) for commit ${commitSha}.`,
        });
      });
      await delay(this.stepDelayMs);

      this.store.transitionPhase("diffing", "Comparing desired Git state with your running app...");
      await delay(this.stepDelayMs);

      const mid = this.store.getSnapshot();
      if (isStateSynced(mid.diff)) {
        return this.store.mutate((draft) => {
          const nowIso = new Date().toISOString();
          draft.snapshot.controller.phase = "synced";
          draft.snapshot.controller.syncStatus = "synced";
          draft.snapshot.controller.lastReconciledAt = nowIso;
          draft.snapshot.controller.activeMessage = "Everything is running smoothly.";
          draft.snapshot.actual.driftDetected = false;
          draft.snapshot.actual.driftReasons = [];
          this.store.appendDeploymentInternal({
            trigger,
            commitSha,
            fromVersion,
            toVersion,
            status: "skipped",
            durationMs: Date.now() - started,
            summary: "No changes detected — deployment skipped (no-op guard).",
          });
          this.store.appendActivityInternal({
            category: "reconcile",
            severity: "success",
            nodeId: "reconciler",
            message: "No changes detected. Running app already matches Git (no-op).",
          });
        });
      }

      this.store.transitionPhase("reconciling", `Preparing update from v${fromVersion} to v${toVersion}...`);
      await delay(this.stepDelayMs);

      this.store.mutate((draft) => {
        draft.snapshot.controller.phase = "deploying";
        draft.snapshot.controller.syncStatus = "syncing";
        draft.snapshot.controller.activeMessage = `Applying v${toVersion} to your running app...`;
        this.store.appendActivityInternal({
          category: "deploy",
          severity: "info",
          nodeId: "deployer",
          message: `Simulated deployment started: v${fromVersion} -> v${toVersion}.`,
        });
      });
      await delay(this.stepDelayMs);

      if (this.store.getSnapshot().controller.simulateNextFailure) {
        return this.store.mutate((draft) => {
          draft.snapshot.controller.simulateNextFailure = false;
          draft.snapshot.controller.phase = "failed";
          draft.snapshot.controller.syncStatus = "failed";
          draft.snapshot.controller.lastError = `Simulated deployment failure while rolling out v${toVersion}. Previous running v${fromVersion} was preserved.`;
          draft.snapshot.controller.activeMessage = "The update could not be completed.";
          this.store.appendDeploymentInternal({
            trigger,
            commitSha,
            fromVersion,
            toVersion,
            status: "failed",
            durationMs: Date.now() - started,
            summary: `Simulated deployment of v${toVersion} failed; kept v${fromVersion}.`,
            error: draft.snapshot.controller.lastError,
          });
          this.store.appendActivityInternal({
            category: "error",
            severity: "error",
            nodeId: "deployer",
            message: draft.snapshot.controller.lastError,
          });
        });
      }

      return this.applyDesiredToActual(started, trigger, fromVersion, toVersion, commitSha, "deploy");
    });
  }

  injectDrift(input: DriftInput): SystemSnapshot {
    if (input.field === "version") {
      if (!SAFE_VERSION.test(input.value)) {
        throw new ValidationError("Drift version must be 1-32 safe characters.");
      }
    } else if (input.field === "replicas") {
      const n = Number.parseInt(input.value, 10);
      if (!Number.isInteger(n) || n < 0 || n > 5) {
        throw new ValidationError("Drift replicas must be an integer between 0 and 5.");
      }
    } else if (input.field === "status") {
      if (input.value !== "stopped" && input.value !== "running" && input.value !== "failed") {
        throw new ValidationError("Drift status must be running, stopped, or failed.");
      }
    } else {
      throw new ValidationError("Unsupported drift field.");
    }

    return this.store.mutate((draft) => {
      const nowIso = new Date().toISOString();
      let reason = "";
      draft.snapshot.actual.services = draft.snapshot.actual.services.map((svc) => {
        if (svc.role !== "app") return svc;
        if (input.field === "version") {
          reason = `Running app version changed unexpectedly to v${input.value}.`;
          return { ...svc, version: input.value, image: `gitsync/sample-app:${input.value}` };
        }
        if (input.field === "replicas") {
          const replicas = Number.parseInt(input.value, 10);
          reason = `Running app replicas changed unexpectedly to ${replicas}.`;
          return { ...svc, replicas };
        }
        const status = input.value as "running" | "stopped" | "failed";
        reason = `Running app container status changed unexpectedly to ${status}.`;
        return {
          ...svc,
          containerStatus: status,
          health: status === "running" ? "healthy" : "unhealthy",
        };
      });

      if (input.field === "version") {
        draft.snapshot.actual.appVersion = input.value;
      }
      draft.snapshot.actual.observedAt = nowIso;
      draft.snapshot.actual.configHash = computeConfigHash(draft.snapshot.actual.services);

      const diff = computeDiff(draft.snapshot.desired, draft.snapshot.actual);
      if (isStateSynced(diff)) {
        draft.snapshot.actual.driftDetected = false;
        draft.snapshot.actual.driftReasons = [];
        draft.snapshot.controller.phase = "synced";
        draft.snapshot.controller.syncStatus = "synced";
        draft.snapshot.controller.activeMessage = "Everything is running smoothly.";
      } else {
        draft.snapshot.actual.driftDetected = true;
        draft.snapshot.actual.driftReasons = [reason];
        draft.snapshot.controller.phase = "drifted";
        draft.snapshot.controller.syncStatus = "drifted";
        draft.snapshot.controller.activeMessage = "Your running application has changed unexpectedly.";
      }
      this.store.appendActivityInternal({
        category: "drift",
        severity: isStateSynced(diff) ? "info" : "warning",
        nodeId: "docker-runtime",
        message: reason,
      });
    });
  }

  async heal(): Promise<SystemSnapshot> {
    return this.store.runExclusive(async () => {
      const started = Date.now();
      const before = this.store.getSnapshot();
      const fromVersion = before.actual.appVersion;
      const toVersion = before.desired.appVersion;
      const commitSha = before.desired.commit.shortSha;

      this.store.mutate((draft) => {
        draft.snapshot.controller.phase = "healing";
        draft.snapshot.controller.syncStatus = "syncing";
        draft.snapshot.controller.lastError = null;
        draft.snapshot.controller.activeMessage = "Restoring your running app to match Git...";
        this.store.appendActivityInternal({
          category: "heal",
          severity: "info",
          nodeId: "controller",
          message: "Self-healing started to restore desired Git state.",
        });
      });
      await delay(this.stepDelayMs);

      this.store.transitionPhase("deploying", `Restoring v${toVersion}...`);
      await delay(this.stepDelayMs);

      return this.applyDesiredToActual(started, "heal", fromVersion, toVersion, commitSha, "heal");
    });
  }

  async rollback(commitSha?: string): Promise<SystemSnapshot> {
    return this.store.runExclusive(async () => {
      const before = this.store.getSnapshot();
      let targetSha = commitSha;

      if (targetSha !== undefined && !SAFE_SHA.test(targetSha)) {
        throw new ValidationError("commitSha must be a 7-40 character hex string.");
      }

      if (!targetSha) {
        // Choose the most recent commit different from current desired, or last known good.
        const fallback = before.commits.find((c) => c.sha !== before.desired.commit.sha) ?? before.commits[0];
        targetSha = fallback?.sha;
      }

      if (!targetSha) {
        throw new ValidationError("No target commit available for rollback.");
      }

      const targetConfig = this.store.getCommitConfig(targetSha);
      if (!targetConfig) {
        throw new ValidationError(`Rollback commit ${targetSha.slice(0, 7)} was not found in history.`);
      }

      const started = Date.now();
      const fromVersion = before.actual.appVersion;
      const toVersion = targetConfig.appVersion;

      this.store.mutate((draft) => {
        draft.snapshot.controller.phase = "rolling_back";
        draft.snapshot.controller.syncStatus = "syncing";
        draft.snapshot.controller.lastError = null;
        draft.snapshot.controller.activeMessage = `Rolling back to commit ${targetConfig.commit.shortSha} (v${toVersion})...`;
        draft.snapshot.desired = targetConfig;
        this.store.appendActivityInternal({
          category: "rollback",
          severity: "warning",
          nodeId: "deployer",
          message: `Rollback started to ${targetConfig.commit.shortSha} (v${toVersion}).`,
        });
      });
      await delay(this.stepDelayMs);

      this.store.transitionPhase("deploying", `Restoring v${toVersion}...`);
      await delay(this.stepDelayMs);

      return this.applyDesiredToActual(
        started,
        "rollback",
        fromVersion,
        toVersion,
        targetConfig.commit.shortSha,
        "rollback"
      );
    });
  }

  reset(): SystemSnapshot {
    const snap = this.store.resetToBaseline();
    this.autoSyncEnabled = snap.controller.autoSync;
    this.restartPolling(snap.controller.pollIntervalMs);
    return snap;
  }

  updateSettings(input: SettingsInput): SystemSnapshot {
    if (input.pollIntervalMs !== undefined) {
      if (
        !Number.isInteger(input.pollIntervalMs) ||
        input.pollIntervalMs < LIMITS.minPollIntervalMs ||
        input.pollIntervalMs > LIMITS.maxPollIntervalMs
      ) {
        throw new ValidationError(
          `pollIntervalMs must be an integer between ${LIMITS.minPollIntervalMs} and ${LIMITS.maxPollIntervalMs}.`
        );
      }
    }
    if (input.runtimeMonitorIntervalMs !== undefined) {
      if (
        !Number.isInteger(input.runtimeMonitorIntervalMs) ||
        input.runtimeMonitorIntervalMs < LIMITS.minRuntimeMonitorMs ||
        input.runtimeMonitorIntervalMs > LIMITS.maxRuntimeMonitorMs
      ) {
        throw new ValidationError(
          `runtimeMonitorIntervalMs must be an integer between ${LIMITS.minRuntimeMonitorMs} and ${LIMITS.maxRuntimeMonitorMs}.`
        );
      }
    }

    const updated = this.store.mutate((draft) => {
      if (typeof input.autoSync === "boolean") {
        draft.snapshot.controller.autoSync = input.autoSync;
      }
      if (input.pollIntervalMs !== undefined) {
        draft.snapshot.controller.pollIntervalMs = input.pollIntervalMs;
        draft.snapshot.desired.rawConfigFiles = buildConfigFiles(
          draft.snapshot.desired.services,
          draft.snapshot.desired.branch,
          input.pollIntervalMs
        );
      }
      if (input.runtimeMonitorIntervalMs !== undefined) {
        draft.snapshot.controller.runtimeMonitorIntervalMs = input.runtimeMonitorIntervalMs;
      }
      if (typeof input.simulateNextFailure === "boolean") {
        draft.snapshot.controller.simulateNextFailure = input.simulateNextFailure;
      }
      this.store.appendActivityInternal({
        category: "system",
        severity: "info",
        nodeId: "controller",
        message: `Settings updated (autoSync=${draft.snapshot.controller.autoSync}, poll=${draft.snapshot.controller.pollIntervalMs}ms, failNext=${draft.snapshot.controller.simulateNextFailure}).`,
      });
    });

    this.autoSyncEnabled = updated.controller.autoSync;
    this.restartPolling(updated.controller.pollIntervalMs);
    return updated;
  }

  startPolling(): void {
    const { pollIntervalMs, autoSync } = this.store.getSnapshot().controller;
    this.autoSyncEnabled = autoSync;
    this.restartPolling(pollIntervalMs);
  }

  stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private restartPolling(intervalMs: number): void {
    this.stopPolling();
    if (!this.autoSyncEnabled) return;
    this.pollTimer = setInterval(() => {
      const snap = this.store.getSnapshot();
      if (!snap.controller.autoSync || snap.controller.isBusy) return;
      if (snap.diff.length > 0 && snap.controller.phase !== "failed") {
        void this.reconcile("auto").catch(() => undefined);
      }
    }, intervalMs);
    this.pollTimer.unref?.();
  }

  private applyDesiredToActual(
    startedMs: number,
    trigger: "manual" | "auto" | "heal" | "rollback",
    fromVersion: string,
    toVersion: string,
    commitSha: string,
    category: "deploy" | "heal" | "rollback"
  ): SystemSnapshot {
    return this.store.mutate((draft) => {
      const nowIso = new Date().toISOString();
      draft.snapshot.actual = {
        source: "simulated",
        observedAt: nowIso,
        appVersion: draft.snapshot.desired.appVersion,
        configHash: draft.snapshot.desired.configHash,
        services: draft.snapshot.desired.services.map((s) => ({
          ...s,
          env: { ...s.env },
          containerStatus: "running",
          health: "healthy",
        })),
        dockerAvailable: false,
        driftDetected: false,
        driftReasons: [],
      };
      draft.snapshot.controller.phase = "synced";
      draft.snapshot.controller.syncStatus = "synced";
      draft.snapshot.controller.lastReconciledAt = nowIso;
      draft.snapshot.controller.lastError = null;
      draft.snapshot.controller.activeMessage = "Everything is running smoothly.";

      const depStatus = category === "rollback" ? "rolled_back" : "succeeded";
      const verb =
        category === "heal"
          ? "Self-healing completed"
          : category === "rollback"
            ? "Rollback completed"
            : "Simulated deployment succeeded";

      this.store.appendDeploymentInternal({
        trigger,
        commitSha,
        fromVersion,
        toVersion,
        status: depStatus,
        durationMs: Date.now() - startedMs,
        summary: `${verb}: running v${toVersion} (${commitSha}).`,
      });
      this.store.appendActivityInternal({
        category,
        severity: "success",
        nodeId: "docker-runtime",
        message: `${verb}: running app now matches Git v${toVersion}.`,
      });
    });
  }

  private currentAppReplicas(): number {
    const app = this.store.getSnapshot().desired.services.find((s) => s.role === "app");
    return app?.replicas ?? 1;
  }
}

import type { SystemSnapshot } from "../../types/domain.js";
import type { DockerService } from "./dockerService.js";
import type { GitSyncStore } from "../state/GitSyncStore.js";

export class RealModeError extends Error {
  readonly code = "MODE_ERROR" as const;
}

export class RealReconciler {
  private readonly store: GitSyncStore;
  private readonly docker: DockerService;

  constructor(store: GitSyncStore, docker: DockerService) {
    this.store = store;
    this.docker = docker;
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
}

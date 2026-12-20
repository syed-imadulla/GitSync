import { randomUUID } from "node:crypto";
import type {
  ActivityEvent,
  ControllerPhase,
  DeploymentRecord,
  DesiredState,
  EventCategory,
  EventSeverity,
  GitCommitInfo,
  NodeId,
  PersistedState,
  SystemSnapshot,
} from "../../types/domain.js";
import { LIMITS } from "../../types/domain.js";
import type { JsonStateRepository } from "../persistence/jsonStateRepository.js";
import { createBaselineState } from "../simulator/simulatorFixtures.js";
import { computeDiff } from "./diffEngine.js";
import { assertTransition } from "./stateMachine.js";

export type SnapshotListener = (snapshot: SystemSnapshot) => void;

export class ConflictError extends Error {
  readonly code = "CONFLICT" as const;
}

export class GitSyncStore {
  private state: PersistedState;
  private readonly repo: JsonStateRepository | null;
  private readonly listeners = new Set<SnapshotListener>();

  constructor(repo: JsonStateRepository | null = null) {
    this.repo = repo;
    if (repo) {
      const loaded = repo.load();
      if (loaded.state) {
        this.state = loaded.state;
        this.state.snapshot.diff = computeDiff(this.state.snapshot.desired, this.state.snapshot.actual);
      } else {
        this.state = createBaselineState();
        if (loaded.warning) {
          console.warn("[GitSyncStore]", loaded.warning);
          this.appendActivityInternal({
            category: "system",
            severity: "warning",
            nodeId: "controller",
            message: loaded.warning,
          });
        }
        repo.saveAtomic(this.state);
      }
    } else {
      this.state = createBaselineState();
    }
  }

  getSnapshot(): SystemSnapshot {
    return structuredClone(this.state.snapshot);
  }

  getCommitConfig(shaOrShort: string): DesiredState | null {
    if (this.state.commitConfigs[shaOrShort]) {
      return structuredClone(this.state.commitConfigs[shaOrShort]);
    }
    const matched = Object.entries(this.state.commitConfigs).find(([sha]) => sha.startsWith(shaOrShort));
    return matched ? structuredClone(matched[1]) : null;
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  mutate(updater: (draft: PersistedState) => void): SystemSnapshot {
    updater(this.state);
    this.state.snapshot.revision += 1;
    this.state.snapshot.diff = computeDiff(this.state.snapshot.desired, this.state.snapshot.actual);
    this.state.snapshot.commits = this.state.snapshot.commits.slice(0, LIMITS.maxCommits);
    this.state.snapshot.deployments = this.state.snapshot.deployments.slice(0, LIMITS.maxDeployments);
    this.state.snapshot.activity = this.state.snapshot.activity.slice(0, LIMITS.maxActivity);

    // Keep commitConfigs bounded to active commit history SHAs.
    const keepShas = new Set(this.state.snapshot.commits.map((c) => c.sha));
    for (const sha of Object.keys(this.state.commitConfigs)) {
      if (!keepShas.has(sha)) {
        delete this.state.commitConfigs[sha];
      }
    }

    if (this.repo) {
      void this.repo.enqueueSave(this.state);
    }

    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
    return snapshot;
  }

  transitionPhase(to: ControllerPhase, activeMessage?: string): SystemSnapshot {
    return this.mutate((draft) => {
      assertTransition(draft.snapshot.controller.phase, to);
      draft.snapshot.controller.phase = to;
      if (activeMessage !== undefined) {
        draft.snapshot.controller.activeMessage = activeMessage;
      }
    });
  }

  addActivity(input: {
    category: EventCategory;
    severity: EventSeverity;
    nodeId?: NodeId;
    message: string;
    details?: Record<string, string | number | boolean>;
  }): void {
    this.mutate(() => {
      this.appendActivityInternal(input);
    });
  }

  appendActivityInternal(input: {
    category: EventCategory;
    severity: EventSeverity;
    nodeId?: NodeId;
    message: string;
    details?: Record<string, string | number | boolean>;
  }): void {
    const event: ActivityEvent = {
      id: `evt-${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      mode: this.state.snapshot.controller.mode,
      category: input.category,
      severity: input.severity,
      message: input.message,
      ...(input.nodeId ? { nodeId: input.nodeId } : {}),
      ...(input.details ? { details: input.details } : {}),
    };
    this.state.snapshot.activity.unshift(event);
  }

  appendDeploymentInternal(record: Omit<DeploymentRecord, "id" | "timestamp" | "mode">): void {
    const full: DeploymentRecord = {
      id: `dep-${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      mode: this.state.snapshot.controller.mode,
      ...record,
    };
    this.state.snapshot.deployments.unshift(full);
  }

  appendCommitInternal(commit: GitCommitInfo, desiredConfig: DesiredState): void {
    this.state.snapshot.commits.unshift(commit);
    this.state.commitConfigs[commit.sha] = structuredClone(desiredConfig);
  }

  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state.snapshot.controller.isBusy) {
      throw new ConflictError("Another reconciliation or deployment operation is already in progress.");
    }
    this.mutate((draft) => {
      draft.snapshot.controller.isBusy = true;
    });
    try {
      return await fn();
    } finally {
      this.mutate((draft) => {
        draft.snapshot.controller.isBusy = false;
      });
    }
  }

  resetToBaseline(): SystemSnapshot {
    return this.mutate((draft) => {
      const baseline = createBaselineState();
      const nextRevision = draft.snapshot.revision;
      baseline.snapshot.revision = nextRevision;
      baseline.snapshot.activity.unshift({
        id: `evt-${randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        mode: "simulation",
        category: "system",
        severity: "info",
        nodeId: "controller",
        message: "Simulation reset to clean baseline v1.0.0.",
      });
      draft.snapshot = baseline.snapshot;
      draft.commitConfigs = baseline.commitConfigs;
    });
  }
}

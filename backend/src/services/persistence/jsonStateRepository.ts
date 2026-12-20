import { existsSync, mkdirSync, openSync, closeSync, fsyncSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { PersistedState } from "../../types/domain.js";
import { LIMITS } from "../../types/domain.js";

function isValidPersistedState(value: unknown): value is PersistedState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<PersistedState>;
  const snap = candidate.snapshot;
  return Boolean(
    snap &&
      typeof snap.revision === "number" &&
      snap.desired &&
      snap.actual &&
      Array.isArray(snap.diff) &&
      snap.controller &&
      Array.isArray(snap.commits) &&
      Array.isArray(snap.deployments) &&
      Array.isArray(snap.activity) &&
      candidate.commitConfigs &&
      typeof candidate.commitConfigs === "object"
  );
}

export class JsonStateRepository {
  private readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
  }

  load(): { state: PersistedState | null; warning: string | null } {
    if (!existsSync(this.filePath)) {
      return { state: null, warning: null };
    }

    try {
      const raw = readFileSync(this.filePath, "utf8");
      const parsed: unknown = JSON.parse(raw);
      if (!isValidPersistedState(parsed)) {
        return {
          state: null,
          warning: `Persisted state at ${path.basename(this.filePath)} failed validation; starting from clean baseline.`,
        };
      }
      // Always clear any stale in-flight busy flag left by an unclean process exit.
      parsed.snapshot.controller.isBusy = false;
      if (typeof parsed.snapshot.controller.runtimeMonitorIntervalMs !== "number") {
        parsed.snapshot.controller.runtimeMonitorIntervalMs = 8000;
      }
      if (parsed.snapshot.system?.gitStatus && parsed.snapshot.system.gitStatus.pinnedCommitSha === undefined) {
        parsed.snapshot.system.gitStatus.pinnedCommitSha = null;
      }
      parsed.snapshot.commits = parsed.snapshot.commits.slice(0, LIMITS.maxCommits);
      parsed.snapshot.deployments = parsed.snapshot.deployments.slice(0, LIMITS.maxDeployments);
      parsed.snapshot.activity = parsed.snapshot.activity.slice(0, LIMITS.maxActivity);
      return { state: parsed, warning: null };
    } catch (err) {
      return {
        state: null,
        warning: `Could not read persisted state (${err instanceof Error ? err.message : "unknown error"}); starting from clean baseline.`,
      };
    }
  }

  saveAtomic(state: PersistedState): void {
    const dir = path.dirname(this.filePath);
    mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    const serialized = JSON.stringify(state, null, 2);

    writeFileSync(tmpPath, serialized, "utf8");
    const fd = openSync(tmpPath, "r");
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmpPath, this.filePath);
  }

  enqueueSave(state: PersistedState): Promise<void> {
    const clone = structuredClone(state);
    this.writeQueue = this.writeQueue.then(() => {
      try {
        this.saveAtomic(clone);
      } catch (err) {
        console.error("[persistence] atomic save failed:", err instanceof Error ? err.message : "unknown error");
      }
    });
    return this.writeQueue;
  }
}

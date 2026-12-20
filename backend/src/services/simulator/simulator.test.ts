import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createAppContext } from "../../app.js";
import type { SystemSnapshot } from "../../types/domain.js";
import { JsonStateRepository } from "../persistence/jsonStateRepository.js";
import { computeDiff, isStateSynced } from "../state/diffEngine.js";
import { ConflictError, GitSyncStore } from "../state/GitSyncStore.js";
import { assertTransition, canTransition } from "../state/stateMachine.js";
import { createBaselineState } from "./simulatorFixtures.js";
import { SimulatorService } from "./simulatorService.js";

describe("Phase 3 GitOps core & simulation engine", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("validates state machine transitions", () => {
    expect(canTransition("detecting", "diffing")).toBe(true);
    expect(canTransition("reconciling", "deploying")).toBe(true);
    expect(canTransition("detecting", "deploying")).toBe(false);
    expect(() => assertTransition("detecting", "deploying")).toThrow("Invalid controller transition");
  });

  it("computes normalized diffs ignoring env key order", () => {
    const base = createBaselineState();
    const desired = base.snapshot.desired;
    const actual = base.snapshot.actual;
    const appActual = actual.services.find((s) => s.role === "app")!;
    appActual.env = { NODE_ENV: "production", APP_VERSION: "1.0.0" };
    expect(isStateSynced(computeDiff(desired, actual))).toBe(true);

    appActual.version = "0.9.0";
    const diff = computeDiff(desired, actual);
    expect(diff).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ service: "web-app", field: "version", desired: "1.0.0", actual: "0.9.0" }),
      ])
    );
  });

  it("runs commit -> reconcile -> no-op -> drift -> heal -> fail -> rollback -> reset", async () => {
    const store = new GitSyncStore(null);
    const sim = new SimulatorService(store, { stepDelayMs: 0 });

    // Clean baseline
    const initial = store.getSnapshot();
    expect(initial.controller.syncStatus).toBe("synced");
    expect(initial.desired.appVersion).toBe("1.0.0");

    // Commit v1.2.0
    const committed = sim.commit({ version: "1.2.0", replicas: 2, message: "bump to 1.2.0" });
    expect(committed.desired.appVersion).toBe("1.2.0");
    expect(committed.actual.appVersion).toBe("1.0.0");
    expect(committed.controller.syncStatus).toBe("out_of_sync");
    expect(committed.diff.length).toBeGreaterThanOrEqual(2);

    // Reconcile applies v1.2.0
    const synced = await sim.reconcile("manual");
    expect(synced.actual.appVersion).toBe("1.2.0");
    expect(synced.controller.syncStatus).toBe("synced");
    expect(synced.deployments[0]?.status).toBe("succeeded");

    // No-op reconcile skips deploy
    const noop = await sim.reconcile("manual");
    expect(noop.controller.syncStatus).toBe("synced");
    expect(noop.deployments[0]?.status).toBe("skipped");

    // Drift injection + self-heal
    const drifted = sim.injectDrift({ field: "status", value: "stopped" });
    expect(drifted.controller.syncStatus).toBe("drifted");
    expect(drifted.actual.driftDetected).toBe(true);

    const healed = await sim.heal();
    expect(healed.controller.syncStatus).toBe("synced");
    expect(healed.actual.driftDetected).toBe(false);

    // Failure injection keeps actual stable at v1.2.0
    sim.updateSettings({ simulateNextFailure: true });
    sim.commit({ version: "2.0.0" });
    const failed = await sim.reconcile("manual");
    expect(failed.controller.syncStatus).toBe("failed");
    expect(failed.actual.appVersion).toBe("1.2.0");
    expect(failed.controller.lastError).toContain("Simulated deployment failure");

    // Rollback restores previous commit (v1.2.0)
    const rolledBack = await sim.rollback();
    expect(rolledBack.controller.syncStatus).toBe("synced");
    expect(rolledBack.desired.appVersion).toBe("1.2.0");
    expect(rolledBack.actual.appVersion).toBe("1.2.0");
    expect(rolledBack.deployments[0]?.status).toBe("rolled_back");

    // Reset returns to baseline v1.0.0
    const reset = sim.reset();
    expect(reset.desired.appVersion).toBe("1.0.0");
    expect(reset.actual.appVersion).toBe("1.0.0");
    expect(reset.controller.syncStatus).toBe("synced");
  });

  it("enforces single-flight execution lock", async () => {
    const store = new GitSyncStore(null);
    const sim = new SimulatorService(store, { stepDelayMs: 40 });
    sim.commit({ version: "1.1.0" });

    const first = sim.reconcile("manual");
    await expect(sim.reconcile("manual")).rejects.toBeInstanceOf(ConflictError);
    await first;
    expect(store.getSnapshot().controller.isBusy).toBe(false);
  });

  it("persists state atomically and recovers cleanly from corrupt JSON", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gitsync-persist-"));
    tempDirs.push(dir);
    const stateFile = path.join(dir, "state.json");

    const repo1 = new JsonStateRepository(stateFile);
    const store1 = new GitSyncStore(repo1);
    const sim1 = new SimulatorService(store1, { stepDelayMs: 0 });
    sim1.commit({ version: "1.5.0" });
    await repo1.enqueueSave({
      snapshot: store1.getSnapshot(),
      commitConfigs: { [store1.getSnapshot().desired.commit.sha]: store1.getSnapshot().desired },
    });

    const repo2 = new JsonStateRepository(stateFile);
    const store2 = new GitSyncStore(repo2);
    expect(store2.getSnapshot().desired.appVersion).toBe("1.5.0");

    // Corrupt file recovery
    writeFileSync(stateFile, "{ broken json", "utf8");
    const repo3 = new JsonStateRepository(stateFile);
    const store3 = new GitSyncStore(repo3);
    expect(store3.getSnapshot().desired.appVersion).toBe("1.0.0");
    expect(store3.getSnapshot().activity[0]?.severity).toBe("warning");
  });

  it("serves REST API, blocks real mode honestly, and streams SSE snapshots", async () => {
    const ctx = createAppContext({
      stateFilePath: null,
      stepDelayMs: 0,
      heartbeatMs: 60000,
      enablePolling: false,
    });
    const server: Server = await new Promise((resolve) => {
      const s = ctx.app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // Real mode rejected honestly
      const modeRes = await fetch(`${baseUrl}/api/mode`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "real" }),
      });
      expect(modeRes.status).toBe(409);
      const modeErr = (await modeRes.json()) as { code: string };
      expect(modeErr.code).toBe("MODE_ERROR");

      // Validation error on bad version
      const badCommit = await fetch(`${baseUrl}/api/simulate/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: "bad version with spaces!" }),
      });
      expect(badCommit.status).toBe(400);

      // Connect SSE and receive initial snapshot
      const controller = new AbortController();
      const sseRes = await fetch(`${baseUrl}/api/events`, { signal: controller.signal });
      expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
      const reader = sseRes.body!.getReader();
      const firstChunk = await reader.read();
      const text = new TextDecoder().decode(firstChunk.value);
      expect(text).toContain("event: snapshot");
      expect(text).toContain('"appVersion":"1.0.0"');

      // Trigger commit and verify live snapshot broadcast
      const commitRes = await fetch(`${baseUrl}/api/simulate/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: "1.3.0" }),
      });
      expect(commitRes.status).toBe(200);
      const committed = (await commitRes.json()) as SystemSnapshot;
      expect(committed.desired.appVersion).toBe("1.3.0");

      const secondChunk = await reader.read();
      const text2 = new TextDecoder().decode(secondChunk.value);
      expect(text2).toContain('"appVersion":"1.3.0"');

      controller.abort();
    } finally {
      ctx.dispose();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});

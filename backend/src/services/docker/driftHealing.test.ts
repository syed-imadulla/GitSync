import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAppContext } from "../../app.js";
import type { ActualState, DesiredState } from "../../types/domain.js";

const GITSYNC = `apiVersion: gitsync/v1
application: web-app
environment: production
version: "1.0.0"
services:
  web-app:
    role: app
  redis:
    role: infra
`;

const COMPOSE = `services:
  web-app:
    image: gitsync-web-app:1.0.0
    ports:
      - "127.0.0.1:8080:8080"
    environment:
      APP_VERSION: "1.0.0"
  redis:
    image: redis:7.2-alpine
`;

function makeObserved(
  version: string,
  opts?: { status?: "running" | "stopped" | "missing"; health?: "healthy" | "unhealthy" }
): ActualState {
  const status = opts?.status ?? "running";
  const health = opts?.health ?? (status === "running" ? "healthy" : "unknown");
  const reasons: string[] = [];
  if (status !== "running") reasons.push(`Service "web-app" is ${status}.`);
  else if (health === "unhealthy") reasons.push('Service "web-app" is unhealthy.');
  else if (version !== "1.0.0") reasons.push(`Service "web-app" running v${version}, Git expects v1.0.0.`);

  return {
    source: "docker",
    observedAt: new Date().toISOString(),
    appVersion: version,
    configHash: "sha256:obs",
    services: [
      {
        name: "web-app",
        image: `gitsync-web-app:${version}`,
        version,
        replicas: status === "running" ? 1 : 0,
        port: 8080,
        containerStatus: status,
        health,
        env: {},
        role: "app",
      },
      {
        name: "redis",
        image: "redis:7.2-alpine",
        version: "7.2-alpine",
        replicas: 1,
        port: 6379,
        containerStatus: "running",
        health: "healthy",
        env: {},
        role: "infra",
      },
    ],
    dockerAvailable: true,
    driftDetected: reasons.length > 0,
    driftReasons: reasons,
  };
}

describe("Phase 6 continuous drift detection & real self-healing", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    while (tempDirs.length > 0) {
      rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  function setupRepo() {
    const appRoot = mkdtempSync(path.join(tmpdir(), "gitsync-p6-root-"));
    const repoDir = mkdtempSync(path.join(tmpdir(), "gitsync-p6-repo-"));
    tempDirs.push(appRoot, repoDir);
    const git = (args: string[]) => execFileSync("git", args, { cwd: repoDir, stdio: "pipe", encoding: "utf8" });
    git(["init", "-b", "main"]);
    git(["config", "user.name", "Test"]);
    git(["config", "user.email", "test@gitsync.local"]);
    writeFileSync(path.join(repoDir, "gitsync.yaml"), GITSYNC);
    writeFileSync(path.join(repoDir, "docker-compose.yml"), COMPOSE);
    git(["add", "."]);
    git(["commit", "-m", "v1.0.0"]);
    return { appRoot, repoDir };
  }

  it("detects stopped container drift without deploying when Auto-Sync is OFF, deduplicates events, then heals manually", async () => {
    const { appRoot, repoDir } = setupRepo();
    const ctx = createAppContext({
      stateFilePath: null,
      stepDelayMs: 0,
      enablePolling: false,
      appRootDir: appRoot,
      gitRepoPath: repoDir,
      gitBranch: "main",
    });

    vi.spyOn(ctx.dockerService, "checkAvailability").mockResolvedValue({ available: true });
    const inspectSpy = vi
      .spyOn(ctx.dockerService, "inspectRuntime")
      .mockResolvedValue(makeObserved("1.0.0", { status: "running" }));
    const deploySpy = vi
      .spyOn(ctx.dockerService, "deploy")
      .mockImplementation(async (desired: DesiredState) => makeObserved(desired.appVersion));

    await ctx.gitService.poll();
    await ctx.realReconciler.enableRealMode();

    // Inject stopped container observation
    inspectSpy.mockResolvedValue(makeObserved("1.0.0", { status: "stopped" }));
    const t1 = await ctx.realReconciler.runMonitorTick();
    expect(t1?.controller.syncStatus).toBe("drifted");
    expect(deploySpy).not.toHaveBeenCalled();

    const driftEventsAfterFirst = ctx.store.getSnapshot().activity.filter((e) => e.category === "drift").length;
    await ctx.realReconciler.runMonitorTick();
    const driftEventsAfterSecond = ctx.store.getSnapshot().activity.filter((e) => e.category === "drift").length;
    expect(driftEventsAfterSecond).toBe(driftEventsAfterFirst); // No duplicate spam!

    // Manual heal restores healthy state
    const healed = await ctx.realReconciler.heal("manual");
    expect(deploySpy).toHaveBeenCalledTimes(1);
    expect(healed.controller.syncStatus).toBe("synced");
    expect(healed.controller.activeMessage).toBe("Your application has been restored.");
    expect(healed.deployments[0]?.status).toBe("succeeded");

    ctx.dispose();
  });

  it("auto-heals drift when Auto-Sync is ON and distinguishes Docker unavailability from drift", async () => {
    const { appRoot, repoDir } = setupRepo();
    const ctx = createAppContext({
      stateFilePath: null,
      stepDelayMs: 0,
      enablePolling: false,
      appRootDir: appRoot,
      gitRepoPath: repoDir,
      gitBranch: "main",
    });

    const availSpy = vi.spyOn(ctx.dockerService, "checkAvailability").mockResolvedValue({ available: true });
    const inspectSpy = vi
      .spyOn(ctx.dockerService, "inspectRuntime")
      .mockResolvedValue(makeObserved("1.0.0", { status: "running" }));
    const deploySpy = vi
      .spyOn(ctx.dockerService, "deploy")
      .mockImplementation(async (desired: DesiredState) => makeObserved(desired.appVersion));

    await ctx.gitService.poll();
    await ctx.realReconciler.enableRealMode();
    ctx.simulator.updateSettings({ autoSync: true });

    // Stopped container triggers automatic self-healing
    inspectSpy.mockResolvedValueOnce(makeObserved("1.0.0", { status: "stopped" }));
    const healed = await ctx.realReconciler.runMonitorTick();
    expect(deploySpy).toHaveBeenCalledTimes(1);
    expect(healed?.controller.syncStatus).toBe("synced");

    // Docker daemon unavailable sets unknown, NOT fabricated stopped drift
    availSpy.mockResolvedValue({ available: false, reason: "daemon offline" });
    const offline = await ctx.realReconciler.runMonitorTick();
    expect(offline?.controller.syncStatus).toBe("unknown");
    expect(offline?.system.dockerConnected).toBe(false);
    expect(offline?.actual.dockerAvailable).toBe(false);

    ctx.dispose();
  });

  it("routes /api/heal by mode, blocks /api/simulate/heal in Real Mode, and validates runtimeMonitorIntervalMs", async () => {
    const { appRoot, repoDir } = setupRepo();
    const ctx = createAppContext({
      stateFilePath: null,
      stepDelayMs: 0,
      enablePolling: false,
      appRootDir: appRoot,
      gitRepoPath: repoDir,
      gitBranch: "main",
    });

    vi.spyOn(ctx.dockerService, "checkAvailability").mockResolvedValue({ available: true });
    vi.spyOn(ctx.dockerService, "inspectRuntime").mockResolvedValue(makeObserved("1.0.0"));
    const deploySpy = vi.spyOn(ctx.dockerService, "deploy").mockResolvedValue(makeObserved("1.0.0"));

    const server: Server = await new Promise((r) => { const s = ctx.app.listen(0, "127.0.0.1", () => r(s)); });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      await ctx.gitService.poll();
      await ctx.realReconciler.enableRealMode();

      const badInterval = await fetch(`${base}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runtimeMonitorIntervalMs: 100 }),
      });
      expect(badInterval.status).toBe(400);

      const simHealBlocked = await fetch(`${base}/api/simulate/heal`, { method: "POST" });
      expect(simHealBlocked.status).toBe(409);

      const realHeal = await fetch(`${base}/api/heal`, { method: "POST" });
      expect(realHeal.status).toBe(200);
      expect(deploySpy).toHaveBeenCalledTimes(1);
    } finally {
      ctx.dispose();
      await new Promise<void>((r) => server.close(() => r()));
    }
  });
});

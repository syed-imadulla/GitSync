import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAppContext } from "../../app.js";
import type { ActualState, DesiredState } from "../../types/domain.js";

const GITSYNC_TPL = (ver: string) => `apiVersion: gitsync/v1
application: web-app
environment: production
version: "${ver}"
services:
  web-app:
    role: app
  redis:
    role: infra
`;

const COMPOSE_TPL = (ver: string) => `services:
  web-app:
    image: gitsync-web-app:${ver}
    ports:
      - "127.0.0.1:8080:8080"
    environment:
      APP_VERSION: "${ver}"
  redis:
    image: redis:7.2-alpine
`;

function makeObserved(version: string, status: "running" | "failed" = "running"): ActualState {
  return {
    source: "docker",
    observedAt: new Date().toISOString(),
    appVersion: version,
    configHash: "sha256:observed",
    services: [
      {
        name: "web-app",
        image: `gitsync-web-app:${version}`,
        version,
        replicas: status === "running" ? 1 : 0,
        port: 8080,
        containerStatus: status,
        health: status === "running" ? "healthy" : "unhealthy",
        env: {},
        role: "app",
      },
      {
        name: "redis",
        image: "redis:7.2-alpine",
        version: "7.2-alpine",
        replicas: status === "running" ? 1 : 0,
        port: 6379,
        containerStatus: status,
        health: status === "running" ? "healthy" : "unknown",
        env: {},
        role: "infra",
      },
    ],
    dockerAvailable: true,
    driftDetected: status !== "running",
    driftReasons: status !== "running" ? ["container failed"] : [],
  };
}

describe("Phase 6 prereq: real-mode rollback routing & revision pinning", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    while (tempDirs.length > 0) {
      rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it("routes Simulation Mode rollback to simulator.rollback() and never calls realReconciler.rollback()", async () => {
    const ctx = createAppContext({ stateFilePath: null, stepDelayMs: 0, enablePolling: false });
    const realSpy = vi.spyOn(ctx.realReconciler, "rollback");
    const simSpy = vi.spyOn(ctx.simulator, "rollback");

    ctx.simulator.commit({ version: "1.1.0" });
    await ctx.simulator.reconcile("manual");

    const server: Server = await new Promise((r) => { const s = ctx.app.listen(0, "127.0.0.1", () => r(s)); });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const res = await fetch(`${base}/api/rollback`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      expect(res.status).toBe(200);
      expect(simSpy).toHaveBeenCalledTimes(1);
      expect(realSpy).not.toHaveBeenCalled();
    } finally {
      ctx.dispose();
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it("routes Real Mode rollback to realReconciler.rollback(), never simulator.rollback(), and pins revision", async () => {
    const appRoot = mkdtempSync(path.join(tmpdir(), "gitsync-rb-root-"));
    const repoDir = mkdtempSync(path.join(tmpdir(), "gitsync-rb-repo-"));
    tempDirs.push(appRoot, repoDir);

    const git = (args: string[]) => execFileSync("git", args, { cwd: repoDir, stdio: "pipe", encoding: "utf8" });
    git(["init", "-b", "main"]);
    git(["config", "user.name", "Test"]);
    git(["config", "user.email", "test@gitsync.local"]);
    writeFileSync(path.join(repoDir, "gitsync.yaml"), GITSYNC_TPL("1.0.0"));
    writeFileSync(path.join(repoDir, "docker-compose.yml"), COMPOSE_TPL("1.0.0"));
    git(["add", "."]);
    git(["commit", "-m", "v1.0.0"]);
    const sha1 = git(["rev-parse", "HEAD"]).trim();

    writeFileSync(path.join(repoDir, "gitsync.yaml"), GITSYNC_TPL("2.0.0"));
    writeFileSync(path.join(repoDir, "docker-compose.yml"), COMPOSE_TPL("2.0.0"));
    git(["add", "."]);
    git(["commit", "-m", "v2.0.0"]);
    const sha2 = git(["rev-parse", "HEAD"]).trim();

    const ctx = createAppContext({
      stateFilePath: null,
      stepDelayMs: 0,
      enablePolling: false,
      appRootDir: appRoot,
      gitRepoPath: repoDir,
      gitBranch: "main",
    });

    vi.spyOn(ctx.dockerService, "checkAvailability").mockResolvedValue({ available: true });
    const deploySpy = vi
      .spyOn(ctx.dockerService, "deploy")
      .mockImplementation(async (desired: DesiredState) => makeObserved(desired.appVersion));
    vi.spyOn(ctx.dockerService, "inspectRuntime").mockImplementation(async (desired: DesiredState) =>
      makeObserved(desired.appVersion)
    );
    const simRollbackSpy = vi.spyOn(ctx.simulator, "rollback");

    const server: Server = await new Promise((r) => { const s = ctx.app.listen(0, "127.0.0.1", () => r(s)); });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const post = (p: string, body: Record<string, unknown> = {}) =>
      fetch(`${base}${p}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

    try {
      await post("/api/git/poll");
      const modeRes = await post("/api/mode", { mode: "real" });
      expect(modeRes.status).toBe(200);

      // Invalid SHA rejected
      const badSha = await post("/api/rollback", { commitSha: "not-a-sha!" });
      expect(badSha.status).toBe(409);

      // Valid Real rollback to sha1 (v1.0.0)
      const rbRes = await post("/api/rollback", { commitSha: sha1 });
      expect(rbRes.status).toBe(200);
      const rbSnap = (await rbRes.json()) as {
        desired: { appVersion: string; commit: { sha: string } };
        actual: { source: string; appVersion: string };
        deployments: Array<{ status: string }>;
        system: { gitStatus: { pinnedCommitSha: string | null } };
      };
      expect(simRollbackSpy).not.toHaveBeenCalled();
      expect(deploySpy).toHaveBeenCalledTimes(1);
      expect(rbSnap.actual.source).toBe("docker");
      expect(rbSnap.actual.appVersion).toBe("1.0.0");
      expect(rbSnap.desired.commit.sha).toBe(sha1);
      expect(rbSnap.deployments[0]?.status).toBe("rolled_back");
      expect(rbSnap.system.gitStatus.pinnedCommitSha).toBe(sha1);

      // Polling while pinned MUST NOT overwrite desired with newer branch tip (sha2)
      const pinnedPoll = await post("/api/git/poll");
      const pinnedSnap = (await pinnedPoll.json()) as {
        desired: { appVersion: string };
        system: { gitStatus: { latestSha: string; pinnedCommitSha: string } };
      };
      expect(pinnedSnap.desired.appVersion).toBe("1.0.0");
      expect(pinnedSnap.system.gitStatus.latestSha).toBe(sha2);
      expect(pinnedSnap.system.gitStatus.pinnedCommitSha).toBe(sha1);

      // Unpinning resumes tracking sha2 (v2.0.0)
      const unpinRes = await post("/api/git/unpin");
      const unpinSnap = (await unpinRes.json()) as {
        desired: { appVersion: string; commit: { sha: string } };
        system: { gitStatus: { pinnedCommitSha: string | null } };
      };
      expect(unpinSnap.system.gitStatus.pinnedCommitSha).toBeNull();
      expect(unpinSnap.desired.commit.sha).toBe(sha2);
      expect(unpinSnap.desired.appVersion).toBe("2.0.0");

      // Failed Docker rollback MUST NOT falsely update ActualState
      deploySpy.mockRejectedValueOnce(new Error("compose up failed"));
      const failRes = await post("/api/rollback", { commitSha: sha1 });
      const failSnap = (await failRes.json()) as {
        controller: { syncStatus: string; lastError: string };
        actual: { appVersion: string };
        deployments: Array<{ status: string }>;
      };
      expect(failSnap.controller.syncStatus).toBe("failed");
      expect(failSnap.controller.lastError).toContain("compose up failed");
      expect(failSnap.actual.appVersion).toBe("2.0.0");
      expect(failSnap.deployments[0]?.status).toBe("failed");
    } finally {
      ctx.dispose();
      await new Promise<void>((r) => server.close(() => r()));
    }
  });
});

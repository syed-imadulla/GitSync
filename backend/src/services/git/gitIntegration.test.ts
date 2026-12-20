import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createAppContext } from "../../app.js";
import { redactSecrets } from "./gitCommandRunner.js";
import { resolveSafeLocalRepoPath, validateBranchName, validateGitHubHttpsUrl } from "./gitConfig.js";
import { parseAndValidateGitConfig, YamlValidationError } from "./yamlValidator.js";

const VALID_GITSYNC = `apiVersion: gitsync/v1
application: web-app
environment: production
version: "1.0.0"
services:
  web-app:
    role: app
  redis:
    role: infra
`;

const VALID_COMPOSE = `services:
  web-app:
    image: gitsync/sample-app:1.0.0
    ports:
      - "8080:8080"
    environment:
      APP_VERSION: "1.0.0"
      NODE_ENV: "production"
    deploy:
      replicas: 1
  redis:
    image: redis:7.2-alpine
    ports:
      - "6379:6379"
`;

function initTempGitRepo(dir: string, files: Record<string, string>, message: string): string {
  const git = (args: string[]) =>
    execFileSync("git", args, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  git(["init", "-b", "main"]);
  git(["config", "user.name", "Test"]);
  git(["config", "user.email", "test@gitsync.local"]);
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(path.join(dir, name), content, "utf8");
  }
  git(["add", "."]);
  git(["commit", "-m", message]);
  return git(["rev-parse", "HEAD"]).trim();
}

function commitFiles(dir: string, files: Record<string, string>, message: string): string {
  const git = (args: string[]) =>
    execFileSync("git", args, { cwd: dir, stdio: "pipe", encoding: "utf8" });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(path.join(dir, name), content, "utf8");
  }
  git(["add", "."]);
  git(["commit", "-m", message]);
  return git(["rev-parse", "HEAD"]).trim();
}

describe("Phase 4 Git & YAML integration", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it("validates GitHub HTTPS URLs, branch names, and redacts tokens", () => {
    expect(validateGitHubHttpsUrl("https://github.com/acme/gitops-config").repoName).toBe(
      "acme/gitops-config"
    );
    expect(() => validateGitHubHttpsUrl("http://github.com/acme/repo")).toThrow();
    expect(() => validateGitHubHttpsUrl("git@github.com:acme/repo.git")).toThrow();
    expect(() => validateGitHubHttpsUrl("https://user:pass@github.com/acme/repo")).toThrow();
    expect(() => validateGitHubHttpsUrl("https://evil.com/acme/repo")).toThrow();
    expect(() => validateGitHubHttpsUrl("https://github.com/acme/repo?foo=1")).toThrow();

    expect(validateBranchName("main")).toBe("main");
    expect(() => validateBranchName("--exec=evil")).toThrow();
    expect(() => validateBranchName("../bad")).toThrow();

    expect(redactSecrets("auth failed for ghp_secret123", ["ghp_secret123"])).toBe(
      "auth failed for ***REDACTED***"
    );
  });

  it("prevents monitoring GitSync's own source repository root", () => {
    const fakeRoot = mkdtempSync(path.join(tmpdir(), "gitsync-self-"));
    tempDirs.push(fakeRoot);
    initTempGitRepo(fakeRoot, { "README.md": "app" }, "init");
    expect(() => resolveSafeLocalRepoPath(fakeRoot, fakeRoot)).toThrow("own source repository");
  });

  it("strictly validates YAML, security rules, and cross-file consistency", () => {
    const dummyCommit = {
      sha: "a".repeat(40),
      shortSha: "aaaaaaa",
      message: "init",
      author: "test",
      timestamp: "2026-12-20T00:00:00Z",
      source: "git" as const,
    };

    const parsed = parseAndValidateGitConfig({
      gitsyncYaml: VALID_GITSYNC,
      composeYaml: VALID_COMPOSE,
      repository: "sample-config-repo",
      branch: "main",
      commit: dummyCommit,
    });
    expect(parsed.source).toBe("git");
    expect(parsed.appVersion).toBe("1.0.0");
    expect(parsed.services).toHaveLength(2);

    // Reject duplicate keys
    expect(() =>
      parseAndValidateGitConfig({
        gitsyncYaml: VALID_GITSYNC,
        composeYaml: `${VALID_COMPOSE}\n  redis:\n    image: redis:7.2-alpine\n`,
        repository: "r",
        branch: "main",
        commit: dummyCommit,
      })
    ).toThrow(YamlValidationError);

    // Reject disallowed dangerous directives (volumes / privileged)
    expect(() =>
      parseAndValidateGitConfig({
        gitsyncYaml: VALID_GITSYNC,
        composeYaml: VALID_COMPOSE.replace("deploy:", "privileged: true\n    deploy:"),
        repository: "r",
        branch: "main",
        commit: dummyCommit,
      })
    ).toThrow(/Disallowed/);

    // Reject secret-like env keys
    expect(() =>
      parseAndValidateGitConfig({
        gitsyncYaml: VALID_GITSYNC,
        composeYaml: VALID_COMPOSE.replace("NODE_ENV: \"production\"", "API_TOKEN: \"leak\""),
        repository: "r",
        branch: "main",
        commit: dummyCommit,
      })
    ).toThrow(/Secret-like/);

    // Reject version mismatch across gitsync.yaml and compose
    expect(() =>
      parseAndValidateGitConfig({
        gitsyncYaml: VALID_GITSYNC.replace('"1.0.0"', '"2.0.0"'),
        composeYaml: VALID_COMPOSE,
        repository: "r",
        branch: "main",
        commit: dummyCommit,
      })
    ).toThrow(/Version mismatch/);
  });

  it("polls real local Git repo by SHA, ignores uncommitted edits, preserves state on invalid YAML, and blocks simulated commits", async () => {
    const appRoot = mkdtempSync(path.join(tmpdir(), "gitsync-app-"));
    const repoDir = mkdtempSync(path.join(tmpdir(), "gitsync-config-"));
    tempDirs.push(appRoot, repoDir);

    const sha1 = initTempGitRepo(
      repoDir,
      { "gitsync.yaml": VALID_GITSYNC, "docker-compose.yml": VALID_COMPOSE },
      "init baseline v1.0.0"
    );

    const ctx = createAppContext({
      stateFilePath: null,
      stepDelayMs: 0,
      enablePolling: false,
      appRootDir: appRoot,
      gitRepoPath: repoDir,
      gitBranch: "main",
    });

    const server: Server = await new Promise((resolve) => {
      const s = ctx.app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      // 1. Poll initial commit
      const res1 = await fetch(`${baseUrl}/api/git/poll`, { method: "POST" });
      expect(res1.status).toBe(200);
      const snap1 = (await res1.json()) as {
        desired: { source: string; appVersion: string; commit: { sha: string } };
        actual: { source: string; appVersion: string };
        system: { gitStatus: { connected: boolean; sourceType: string; latestSha: string } };
      };
      expect(snap1.desired.source).toBe("git");
      expect(snap1.desired.commit.sha).toBe(sha1);
      expect(snap1.actual.source).toBe("simulated");
      expect(snap1.system.gitStatus.connected).toBe(true);
      expect(snap1.system.gitStatus.sourceType).toBe("local");

      // 2. Simulated commit is blocked while Git is authoritative
      const blocked = await fetch(`${baseUrl}/api/simulate/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: "9.9.9" }),
      });
      expect(blocked.status).toBe(409);

      // 3. Uncommitted working-tree edit is NOT imported
      writeFileSync(path.join(repoDir, "gitsync.yaml"), VALID_GITSYNC.replace('"1.0.0"', '"3.0.0"'));
      const resUncommitted = await fetch(`${baseUrl}/api/git/poll`, { method: "POST" });
      const snapUncommitted = (await resUncommitted.json()) as {
        desired: { appVersion: string };
        system: { gitStatus: { hasUncommittedChanges: boolean } };
      };
      expect(snapUncommitted.desired.appVersion).toBe("1.0.0");
      expect(snapUncommitted.system.gitStatus.hasUncommittedChanges).toBe(true);

      // 4. Real commit to v1.2.0 updates Desired State while Actual remains simulated v1.0.0
      const sha2 = commitFiles(
        repoDir,
        {
          "gitsync.yaml": VALID_GITSYNC.replace('"1.0.0"', '"1.2.0"'),
          "docker-compose.yml": VALID_COMPOSE.replaceAll("1.0.0", "1.2.0"),
        },
        "release v1.2.0"
      );
      const res2 = await fetch(`${baseUrl}/api/git/poll`, { method: "POST" });
      const snap2 = (await res2.json()) as {
        desired: { appVersion: string; commit: { sha: string } };
        actual: { source: string; appVersion: string };
        controller: { syncStatus: string };
      };
      expect(snap2.desired.appVersion).toBe("1.2.0");
      expect(snap2.desired.commit.sha).toBe(sha2);
      expect(snap2.actual.source).toBe("simulated");
      expect(snap2.actual.appVersion).toBe("1.0.0");
      expect(snap2.controller.syncStatus).toBe("out_of_sync");

      // 5. Invalid YAML commit preserves previous valid Desired State (v1.2.0)
      commitFiles(repoDir, { "gitsync.yaml": "apiVersion: invalid/v9\n" }, "broken yaml");
      const resBad = await fetch(`${baseUrl}/api/git/poll`, { method: "POST" });
      const snapBad = (await resBad.json()) as {
        desired: { appVersion: string };
        system: { gitStatus: { connected: boolean; error: string | null } };
      };
      expect(snapBad.desired.appVersion).toBe("1.2.0");
      expect(snapBad.system.gitStatus.connected).toBe(false);
      expect(snapBad.system.gitStatus.error).toContain("Unsupported apiVersion");

      // Also check real sample template parses cleanly
      const tplGs = readFileSync(path.resolve("examples/sample-config-template/gitsync.yaml"), "utf8");
      const tplCc = readFileSync(path.resolve("examples/sample-config-template/docker-compose.yml"), "utf8");
      expect(
        parseAndValidateGitConfig({
          gitsyncYaml: tplGs,
          composeYaml: tplCc,
          repository: "sample-config-repo",
          branch: "main",
          commit: { sha: sha1, shortSha: sha1.slice(0, 7), message: "init", author: "t", timestamp: "2026-12-20T00:00:00Z", source: "git" },
        }).appVersion
      ).toBe("1.0.0");
    } finally {
      ctx.dispose();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});

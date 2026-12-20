import { describe, expect, it } from "vitest";
import { resolveAppRootDir } from "../../config/paths.js";
import { assertAllowedDockerArgs, DockerCommandError } from "./dockerCommandRunner.js";
import {
  extractVersionFromImageOrLabel,
  mapContainerHealth,
  mapContainerStatus,
  parseComposePsJson,
} from "./dockerInspector.js";

describe("Phase 5 Docker adapter unit & security checks", () => {
  it("resolves GitSync app root reliably without relying on cwd", () => {
    const root = resolveAppRootDir();
    expect(root.endsWith("/devops")).toBe(true);
    expect(() => resolveAppRootDir("/definitely/nonexistent/path")).toThrow();
  });

  it("enforces strict Docker CLI command allowlist", () => {
    expect(() => assertAllowedDockerArgs(["info", "--format", "{{.ServerVersion}}"])).not.toThrow();
    expect(() => assertAllowedDockerArgs(["compose", "-p", "gitsync-demo", "config"])).not.toThrow();
    expect(() => assertAllowedDockerArgs(["compose", "-p", "gitsync-demo", "up", "-d"])).not.toThrow();
    expect(() => assertAllowedDockerArgs(["compose", "-p", "gitsync-demo", "ps", "--all", "--format", "json"])).not.toThrow();
    expect(() => assertAllowedDockerArgs(["image", "inspect", "gitsync-web-app:1.0.0"])).not.toThrow();

    // Disallowed arbitrary Docker commands
    expect(() => assertAllowedDockerArgs(["exec", "abc", "sh"])).toThrow(DockerCommandError);
    expect(() => assertAllowedDockerArgs(["rm", "-f", "abc"])).toThrow(DockerCommandError);
    expect(() => assertAllowedDockerArgs(["run", "--privileged", "alpine"])).toThrow(DockerCommandError);
    expect(() => assertAllowedDockerArgs(["pull", "evil/image"])).toThrow(DockerCommandError);
    expect(() => assertAllowedDockerArgs(["image", "rm", "gitsync-web-app:1.0.0"])).toThrow(DockerCommandError);
    expect(() => assertAllowedDockerArgs(["compose", "exec", "web-app", "sh"])).toThrow(DockerCommandError);
  });

  it("parses both NDJSON and JSON-array outputs from docker compose ps", () => {
    const id1 = "a".repeat(64);
    const id2 = "b".repeat(12);
    const ndjson = [
      JSON.stringify({ ID: id1, Service: "web-app", State: "running", Health: "healthy", Image: "gitsync-web-app:1.0.0" }),
      JSON.stringify({ ID: id2, Service: "redis", State: "running", Image: "redis:7.2-alpine" }),
      JSON.stringify({ ID: "not-a-hex-id!", Service: "evil" }),
    ].join("\n");

    const parsed = parseComposePsJson(ndjson);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.Service).toBe("web-app");
    expect(parsed[1]?.Service).toBe("redis");

    const arr = parseComposePsJson(JSON.stringify([{ ID: id1, Service: "web-app", State: "exited" }]));
    expect(arr).toHaveLength(1);
    expect(arr[0]?.State).toBe("exited");
  });

  it("maps container state, health, and version labels accurately", () => {
    expect(mapContainerStatus("running")).toBe("running");
    expect(mapContainerStatus("exited")).toBe("stopped");
    expect(mapContainerStatus("dead")).toBe("failed");
    expect(mapContainerStatus("restarting")).toBe("restarting");

    expect(mapContainerHealth("healthy", "running")).toBe("healthy");
    expect(mapContainerHealth("unhealthy", "running")).toBe("unhealthy");
    expect(mapContainerHealth("starting", "running")).toBe("starting");
    expect(mapContainerHealth("", "stopped")).toBe("unknown");

    expect(extractVersionFromImageOrLabel("2.0.0", "gitsync-web-app:1.0.0")).toBe("2.0.0");
    expect(extractVersionFromImageOrLabel(undefined, "gitsync-web-app:1.0.0")).toBe("1.0.0");
    expect(extractVersionFromImageOrLabel(undefined, "redis")).toBe("unknown");
  });
});

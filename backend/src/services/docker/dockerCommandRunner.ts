import { execFile } from "node:child_process";

const ALLOWED_TOP_LEVEL = new Set(["info", "build", "image", "compose", "inspect"]);
const ALLOWED_COMPOSE_SUB = new Set(["version", "config", "up", "ps", "down"]);
const ALLOWED_IMAGE_SUB = new Set(["inspect"]);

export class DockerCommandError extends Error {
  readonly code = "DOCKER_ERROR" as const;
}

export function assertAllowedDockerArgs(args: readonly string[]): void {
  const top = args[0];
  if (!top || !ALLOWED_TOP_LEVEL.has(top)) {
    throw new DockerCommandError(`Disallowed docker command: ${top ?? "(empty)"}`);
  }
  if (top === "image") {
    const sub = args[1];
    if (!sub || !ALLOWED_IMAGE_SUB.has(sub)) {
      throw new DockerCommandError(`Disallowed docker image subcommand: ${sub ?? "(empty)"}`);
    }
  }
  if (top === "compose") {
    const sub = args.find(
      (a, idx) =>
        idx > 0 &&
        !a.startsWith("-") &&
        args[idx - 1] !== "-p" &&
        args[idx - 1] !== "-f" &&
        args[idx - 1] !== "--env-file"
    );
    if (!sub || !ALLOWED_COMPOSE_SUB.has(sub)) {
      throw new DockerCommandError(`Disallowed docker compose subcommand: ${sub ?? "(empty)"}`);
    }
  }
}

export interface RunDockerOptions {
  cwd?: string;
  timeoutMs?: number;
  maxBuffer?: number;
}

export async function runDocker(
  args: readonly string[],
  options?: RunDockerOptions
): Promise<string> {
  assertAllowedDockerArgs(args);

  return new Promise<string>((resolve, reject) => {
    execFile(
      "docker",
      [...args],
      {
        cwd: options?.cwd,
        shell: false,
        timeout: options?.timeoutMs ?? 120000,
        maxBuffer: options?.maxBuffer ?? 4 * 1024 * 1024,
        encoding: "utf8",
      },
      (err, stdout, stderr) => {
        if (err) {
          const msg = (stderr || err.message || "Docker command failed").trim().slice(0, 1000);
          reject(new DockerCommandError(msg));
          return;
        }
        resolve(stdout);
      }
    );
  });
}

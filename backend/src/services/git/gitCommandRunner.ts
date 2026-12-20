import { execFile } from "node:child_process";

const ALLOWED_GIT_COMMANDS = new Set([
  "clone",
  "fetch",
  "status",
  "branch",
  "rev-parse",
  "log",
  "show",
  "remote",
  "check-ref-format",
]);

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_BUFFER = 2 * 1024 * 1024;

export class GitCommandError extends Error {
  readonly code = "GIT_ERROR" as const;
}

export function redactSecrets(input: string, secrets: readonly (string | undefined)[]): string {
  let out = input;
  for (const secret of secrets) {
    if (secret && secret.length > 0) {
      out = out.split(secret).join("***REDACTED***");
    }
  }
  return out.replace(/https:\/\/[^/@\s]+@github\.com/gi, "https://***REDACTED***@github.com");
}

export interface RunGitOptions {
  cwd: string;
  timeoutMs?: number;
  githubToken?: string | undefined;
}

export async function runGit(args: readonly string[], options: RunGitOptions): Promise<string> {
  const command = args[0];
  if (!command || !ALLOWED_GIT_COMMANDS.has(command)) {
    throw new GitCommandError(`Disallowed git command: ${command ?? "(empty)"}`);
  }

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: "0",
  };

  const token = options.githubToken?.trim();
  if (token) {
    // Ephemeral Basic Auth header via env only — never in CLI args or remote URLs.
    const encoded = Buffer.from(`x-access-token:${token}`).toString("base64");
    env.GIT_CONFIG_COUNT = "1";
    env.GIT_CONFIG_KEY_0 = "http.https://github.com/.extraheader";
    env.GIT_CONFIG_VALUE_0 = `AUTHORIZATION: basic ${encoded}`;
  }

  return new Promise<string>((resolve, reject) => {
    execFile(
      "git",
      [...args],
      {
        cwd: options.cwd,
        shell: false,
        timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        maxBuffer: DEFAULT_MAX_BUFFER,
        encoding: "utf8",
        env,
      },
      (err, stdout, stderr) => {
        if (err) {
          const detail = redactSecrets((stderr || err.message || "Git command failed").trim(), [token]);
          reject(new GitCommandError(detail));
          return;
        }
        resolve(stdout);
      }
    );
  });
}

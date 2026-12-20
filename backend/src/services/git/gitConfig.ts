import { existsSync, realpathSync } from "node:fs";
import path from "node:path";

export class GitConfigError extends Error {
  readonly code = "GIT_ERROR" as const;
}

export interface ValidatedGitHubUrl {
  normalizedUrl: string;
  repoName: string;
}

export function validateGitHubHttpsUrl(rawUrl: string): ValidatedGitHubUrl {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new GitConfigError("Repository URL must be a valid HTTPS GitHub URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new GitConfigError("Only HTTPS GitHub repository URLs are allowed.");
  }
  if (parsed.hostname.toLowerCase() !== "github.com") {
    throw new GitConfigError("Only github.com HTTPS repositories are allowed.");
  }
  if (parsed.username || parsed.password) {
    throw new GitConfigError("Do not embed credentials inside the repository URL; use GITHUB_TOKEN.");
  }
  if (parsed.search || parsed.hash) {
    throw new GitConfigError("Repository URL must not contain query parameters or fragments.");
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length !== 2) {
    throw new GitConfigError("Repository URL path must be /<owner>/<repo>.");
  }
  const owner = segments[0]!;
  const repoRaw = segments[1]!.replace(/\.git$/i, "");
  const safeSeg = /^[a-zA-Z0-9._-]+$/;
  if (!safeSeg.test(owner) || !safeSeg.test(repoRaw)) {
    throw new GitConfigError("Repository owner or name contains invalid characters.");
  }

  return {
    normalizedUrl: `https://github.com/${owner}/${repoRaw}.git`,
    repoName: `${owner}/${repoRaw}`,
  };
}

export function validateBranchName(branch: string): string {
  const trimmed = branch.trim();
  if (!trimmed || trimmed.startsWith("-") || trimmed.includes("..") || /[\s~^:?*[\\]/.test(trimmed)) {
    throw new GitConfigError(`Invalid branch name: ${branch}`);
  }
  return trimmed;
}

export function resolveSafeLocalRepoPath(repoPath: string, appRootDir: string): string {
  const resolved = path.resolve(appRootDir, repoPath.trim());
  if (!existsSync(resolved)) {
    throw new GitConfigError("Configured local Git repository path does not exist.");
  }

  const realTarget = realpathSync(resolved);
  const realAppRoot = realpathSync(appRootDir);
  if (realTarget === realAppRoot) {
    throw new GitConfigError("GitSync cannot monitor its own source repository as a deployment target.");
  }

  if (!existsSync(path.join(realTarget, ".git")) && !existsSync(path.join(realTarget, "HEAD"))) {
    throw new GitConfigError("Configured path is not a Git repository.");
  }

  return realTarget;
}

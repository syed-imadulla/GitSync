import { existsSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Resolves the GitSync repository root reliably regardless of process.cwd().
 * Honors GITSYNC_APP_ROOT when set and valid; otherwise walks up from this module.
 */
export function resolveAppRootDir(override?: string): string {
  const envRoot = override?.trim() || process.env.GITSYNC_APP_ROOT?.trim();
  if (envRoot) {
    const resolved = path.resolve(envRoot);
    if (!existsSync(resolved)) {
      throw new Error(`GITSYNC_APP_ROOT does not exist: ${resolved}`);
    }
    return realpathSync(resolved);
  }

  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  // Works from both backend/src/config/ and backend/dist/config/ (3 levels up = repo root).
  const candidate = path.resolve(thisDir, "../../..");
  if (!existsSync(path.join(candidate, "package.json"))) {
    throw new Error(`Unable to determine GitSync app root from ${thisDir}`);
  }
  return realpathSync(candidate);
}

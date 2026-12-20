import { cpSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const templateDir = path.join(rootDir, "examples", "sample-config-template");
const targetDir = path.join(rootDir, "examples", "sample-config-repo");

if (existsSync(path.join(targetDir, ".git"))) {
  console.log(`[bootstrap] sample config repo already exists at ${targetDir} (leaving untouched).`);
  process.exit(0);
}

mkdirSync(targetDir, { recursive: true });
cpSync(templateDir, targetDir, { recursive: true });

const git = (args) =>
  execFileSync("git", args, {
    cwd: targetDir,
    stdio: "pipe",
    encoding: "utf8",
  });

git(["init", "-b", "main"]);
git(["config", "user.name", "GitSync Sample"]);
git(["config", "user.email", "sample@gitsync.local"]);
git(["add", "gitsync.yaml", "docker-compose.yml", "README.md"]);
git(["commit", "-m", "init: baseline web-app v1.0.0 configuration"]);

console.log(`[bootstrap] initialized standalone sample config repo at ${targetDir}`);

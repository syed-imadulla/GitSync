# GitSync — Security & Safety Design

## 1. Threat Boundaries
GitSync is a local/educational GitOps Control Center that interacts with Git repositories and Docker Compose. Even in a PBL project, accidental command injection, leaked tokens, or unintended container manipulation must be impossible by design.

## 2. Rules & Mitigations

### Secret Management
- Store all credentials (`GITHUB_TOKEN`, optional `GITSYNC_REPO_URL`, `GITSYNC_REPO_PATH`) strictly in backend `.env` (gitignored).
- Never prefix secrets with `VITE_` or return them in `/api/health`, `/api/state`, SSE payloads, or error messages.
- Provide `.env.example` with placeholders only.
- Mask any token-bearing URLs before logging or sending `repoPathLabel` to the frontend.

### No Arbitrary Command Execution
- All Git and Docker CLI calls use `child_process.execFile` with **fixed argument arrays** (`shell: false`).
- Never pass user-provided strings into `sh -c`, `exec`, or template-interpolated shell commands.
- Allowed Git commands: `status`, `rev-parse`, `log`, `fetch`, `pull --ff-only`, `show`, `branch --show-current`.
- Allowed Docker commands: `docker info`, `docker compose -f <approved> config`, `docker compose -f <approved> ps --format json`, `docker compose -f <approved> up -d`, `docker compose -f <approved> down` (only on explicit reset/teardown if added).

### Repository & File Boundary
- GitSync operates ONLY on the configured repository path (`GITSYNC_REPO_PATH`, defaulting to `examples/sample-config-repo/`).
- All YAML/Compose file reads resolve paths against the repo root and reject any path escaping it (path traversal guard).
- Strictly disallow reading or modifying GitSync's own source repository as a deployment target.

### YAML & Compose Validation Gate
- Parse YAML with safe schema loading (no JS eval/custom unsafe tags).
- Validate `gitsync.yaml` against an explicit schema (service names, version regex, replica bounds `1..5`, port bounds, env key/value limits).
- Always run `docker compose config` validation before executing `docker compose up -d`.
- Reject dangerous Compose fields in untrusted/edited config (e.g., `privileged: true`, arbitrary host `/` bind mounts, `network_mode: host`, Docker socket mounts).

### Browser / Docker Isolation
- The browser never communicates with `/var/run/docker.sock` or Docker TCP ports.
- Only the backend inspects and invokes scoped Docker Compose operations.

### Mode Honesty & Failure Safety
- Never silently mask a failed Real Mode Git/Docker call by falling back to Simulation Mode.
- Surface concise, actionable error messages without dumping raw environment variables or stack secrets.
- Bind backend server to `127.0.0.1` by default unless configured otherwise.

## 3. Explicit Scope Note
GitSync is an educational GitOps control center demonstrating declarative reconciliation principles inspired by Argo CD. It is **not** hardened as a multi-tenant production orchestrator and assumes a trusted local operator.

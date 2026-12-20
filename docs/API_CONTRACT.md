# GitSync — API Contract

Base URL: `/api` (proxied by Vite in development).
Content-Type: `application/json` (except SSE endpoint `text/event-stream`).

## 1. Error Response Format
```json
{
  "error": "Human-readable message",
  "code": "CONFLICT | VALIDATION_ERROR | MODE_ERROR | GIT_ERROR | DOCKER_ERROR | INTERNAL_ERROR"
}
```

## 2. Read & Stream Endpoints

| Method | Path | Purpose | Response |
|--------|------|---------|----------|
| `GET` | `/api/health` | Liveness + dependency summary | `{ status: "ok", mode, dockerConnected, gitConnected, uptimeSec }` |
| `GET` | `/api/state` | Full current `SystemSnapshot` | `SystemSnapshot` |
| `GET` | `/api/events` | Real-time Server-Sent Events stream | SSE stream (`snapshot`, `activity`, `heartbeat`) |
| `GET` | `/api/commits` | Recent commit history | `{ commits: GitCommitInfo[] }` |
| `GET` | `/api/deployments` | Deployment history | `{ deployments: DeploymentRecord[] }` |
| `GET` | `/api/activity` | Activity log (optional `?category=`) | `{ activity: ActivityEvent[] }` |

### SSE Event Format (`GET /api/events`)
- Initial event on connect:
  ```text
  event: snapshot
  data: <JSON SystemSnapshot>
  ```
- Subsequent state changes:
  ```text
  event: snapshot
  data: <JSON SystemSnapshot>
  ```
- Keep-alive every 15s:
  ```text
  event: heartbeat
  data: {"ts":"2026-12-20T10:30:00.000Z"}
  ```
Sending full `SystemSnapshot` on transitions keeps the frontend dead simple, eliminates missed-delta desync bugs, and stays tiny (< 30KB with bounded history).

## 3. Control & Mode Endpoints

| Method | Path | Request Body | Purpose |
|--------|------|--------------|---------|
| `POST` | `/api/mode` | `{ "mode": "simulation" \| "real" }` | Switch operating mode cleanly (rejects `real` if prerequisites fail with descriptive message) |
| `POST` | `/api/settings` | `{ "autoSync"?: boolean, "pollIntervalMs"?: number, "runtimeMonitorIntervalMs"?: number, "simulateNextFailure"?: boolean }` | Update safe controller toggles and restart active timers (`pollIntervalMs`: 3000–60000, `runtimeMonitorIntervalMs`: 5000–60000) |
| `POST` | `/api/heal` | `{}` | Mode-routed self-healing: `realReconciler.heal("manual")` in `real` mode, `simulator.heal()` in `simulation` mode |
| `POST` | `/api/reconcile` | `{ "trigger"?: "manual" }` | Run GitOps detect → diff → reconcile cycle (`409` if busy) |
| `POST` | `/api/rollback` | `{ "commitSha"?: string }` | Mode-routed rollback: `simulator.rollback()` in `simulation`, `realReconciler.rollback()` (with Git revision pinning) in `real` |
| `POST` | `/api/git/unpin` | `{}` | Release active rollback revision pin and resume tracking the configured branch |

## 4. Simulation Endpoints (Valid only when `mode === "simulation"`)

| Method | Path | Request Body | Purpose |
|--------|------|--------------|---------|
| `POST` | `/api/simulate/commit` | `{ "version": "1.2.0", "replicas"?: 2, "env"?: { ... }, "message"?: "..." }` | Update simulated Desired State & create simulated commit |
| `POST` | `/api/simulate/drift` | `{ "field": "version" \| "replicas" \| "status", "value": "..." }` | Mutate simulated Actual State to demonstrate drift |
| `POST` | `/api/simulate/heal` | `{}` | Trigger self-healing reconciliation back to Desired State |
| `POST` | `/api/simulate/reset` | `{}` | Reset simulation to clean baseline `v1.0.0` |

## 5. Git Integration Endpoints (Source/Runtime Separation)
Git polling works whenever `GITSYNC_REPO_PATH` or `GITSYNC_REPO_URL` is configured, both in Simulation Mode (simulated runtime) and Real Deployment Mode (Docker Compose runtime).

| Method | Path | Request Body | Purpose |
|--------|------|--------------|---------|
| `GET` | `/api/git/status` | — | Return safe `GitSourceStatus` (type, connected, branch, SHA, uncommitted warning, auth boolean, error) |
| `POST` | `/api/git/poll` | `{}` | Fetch/inspect configured Git repo by committed SHA, validate YAML, update Desired State (`409` if busy) |

When `desired.source === "git"`, `POST /api/simulate/commit` returns `409 MODE_ERROR` so simulated commits never silently overwrite real Git configuration.

## 6. Validation Rules
- `version`: semver-like safe token (`/^[0-9a-zA-Z._-]{1,32}$/`).
- `replicas`: integer `1..5`.
- `env`: max 20 keys, alphanumeric/underscore key names, string values ≤ 256 chars.
- `pollIntervalMs`: integer `3000..60000`.
- `commitSha`: hex string (`/^[0-9a-f]{7,40}$/`).
- All simulation endpoints return `409 MODE_ERROR` when called in `real` mode.

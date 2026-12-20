# GitSync Project Explainer — Complete Study Guide

> **One Repository. One Source of Truth. Automated Deployments.**  
> Written for a CSE student presenting **GitSync: Interactive GitOps Control Center** to college faculty, PBL evaluators, and technical peers.

---

## Quick Status Snapshot (Verified Facts)

| Item | Current Verified State |
|------|------------------------|
| Application repo | `https://github.com/syed-imadulla/GitSync.git` (`main`) |
| GitOps config repo | `https://github.com/syed-imadulla/gitsync-config.git` (`main`) |
| Verified remote commit | `8f1a159cc13f7fb47e7f99102d406fe6864b42ca` |
| Git source type | `github` (HTTPS, connected, public repo) |
| Operating mode (current health) | `simulation` (`dockerConnected: false`, `gitConnected: true`) |
| Sample Docker app | `GitSync Sample App` `v1.0.0` (verified on `127.0.0.1:8080/version`) |
| Automated tests | `29/29` passing across `8` Vitest test files |
| Production dependency audit | `0` vulnerabilities (`npm audit --omit=dev`) |

*Important honesty note:* The backend is currently running in **Simulation Mode** (so Docker is reported inactive by `/api/health` right now). Live Docker Compose deployment, drift detection, self-healing, and rollback were verified during Phases 5–6 against the local Docker daemon (`29.1.3` / Compose `v2.40.3`) and project `gitsync-demo`.

---

## A. The Problem

Imagine a small team deploying a web application manually:
1. A developer builds the new version on their laptop.
2. Someone SSHs into a server, edits a config file by hand, and restarts a container.
3. A week later, during an outage, another engineer changes an environment variable directly on the server to "fix it quickly" and forgets to tell anyone.
4. Now **nobody knows what is actually running**, the documentation is outdated, Git doesn't match production, and rolling back means guessing what the old server looked like.

That gap causes four real-world problems:
- **Configuration inconsistency:** "It worked on my machine" or staging doesn't match production.
- **Configuration drift:** Live servers silently diverge from approved configuration.
- **Error-prone manual recovery:** Fixing or rolling back under pressure depends on human memory.
- **Zero visibility:** Developers can't easily see *what should be running*, *what is actually running*, and *why they differ*.

**GitSync solves this** by treating a Git repository as the single source of truth and making the entire deployment, comparison, drift detection, recovery, and rollback loop visible in one interactive control center.

---

## B. GitOps Explained (In Simple Language)

**Simple analogy:** Think of a restaurant kitchen.
- **Git (Desired State)** is the **order ticket** written down and pinned on the rail. Everyone agrees it is the official truth.
- **Docker Runtime (Actual State)** is the **food actually sitting on the counter**.
- **The Controller / Chef (Reconciliation Engine)** constantly checks: *"Does the food on the counter match the order ticket?"*
- If the ticket changes to "2 pizzas" and only 1 is on the counter, the chef cooks the missing one (**reconciliation**).
- If someone secretly takes a pizza off the counter, the counter no longer matches the ticket (**configuration drift**).
- Putting the missing pizza back automatically is **self-healing**.

### Key Definitions

| Term | Plain-English Meaning | In GitSync |
|------|-----------------------|------------|
| **GitOps** | Managing deployments declaratively using Git as the single source of truth and an automated loop that keeps runtime aligned with Git. | GitSync polls `gitsync-config`, validates YAML, reconciles state, and deploys with Docker Compose. |
| **Desired State** | What the system *should* look like according to approved configuration files in Git. | Parsed from `gitsync.yaml` + `docker-compose.yml` at a committed SHA. |
| **Actual State** | What is *really* running right now in the runtime environment. | Observed from `docker compose ps` + HTTP `/version` (Real Mode), or clearly labeled simulator state (Simulation Mode). |
| **Source of Truth** | The one authoritative place you trust when things disagree. | The GitOps config repo (`syed-imadulla/gitsync-config`), **never** the application source repo (`GitSync.git`). |
| **Reconciliation** | Comparing Desired State vs Actual State and taking only the actions needed to make Actual match Desired. | Handled by `RealReconciler` (Real Mode) or `SimulatorService` (Simulation Mode). |
| **Configuration Drift** | When the live runtime changes unexpectedly (e.g., someone stops a container or edits runtime state) without a Git commit. | Detected by continuous runtime monitoring (`runMonitorTick`). |
| **Self-Healing** | Automatically bringing a drifted runtime back to the Desired State recorded in Git. | Triggered automatically when Auto-Sync is ON (capped at 2 consecutive attempts), or manually via `POST /api/heal`. |

---

## C. What GitSync Actually Does

GitSync is an **interactive GitOps Control Center** built as a single-page web application backed by a Node.js/Express control engine. It lets you *see* and *operate* the entire GitOps lifecycle in real time.

### The 5-Stage Architecture

```text
Git Repository  →  GitOps Controller  →  Reconciliation Engine  →  Deployment Engine  →  Docker Runtime
     (Git)           (Controller)             (Compare)               (Deploy)          (Running App)
```

| Stage | UI Label | Responsibility |
|-------|----------|----------------|
| 1. **Git Repository** | `Git` | Stores declarative config (`gitsync.yaml`, `docker-compose.yml`) with full commit history. Separate from GitSync's own source code. |
| 2. **GitOps Controller** | `Controller` | Polls Git for new commits, manages the deterministic state machine (FSM), holds the single-flight lock, and broadcasts live updates over SSE. |
| 3. **Reconciliation Engine** | `Compare` | Normalizes and diffs Desired State (from Git) against Actual State (from runtime). Skips unnecessary deployments when nothing changed (**no-op guard**). |
| 4. **Deployment Engine** | `Deploy` | In Real Mode, validates Compose config (`docker compose config --quiet`), builds/runs the sample app via `execFile`, and runs safely without shell injection. |
| 5. **Docker Runtime** | `Running App` | The actual containers (`gitsync-demo`: `web-app` on `127.0.0.1:8080`, internal-only `redis`). Independently inspected after every deploy and on every monitor tick. |

**Key feedback loop:** Runtime observations flow *back* to the Controller (`Actual State` inside `GitSyncStore`), which compares them against `Desired State` and pushes a full `SystemSnapshot` to the React dashboard via **Server-Sent Events (`GET /api/events`)**.

### One Single Source of Truth in Code
Everything in the backend flows through **one** `GitSyncStore`:
1. `DesiredState` — from Git (or simulation model)
2. `ActualState` — from Docker inspection (or explicitly labeled simulated runtime)
3. `ControllerState` — FSM phase, mode (`simulation` | `real`), `autoSync`, errors, busy lock
4. `DeploymentRecord[]` — bounded history (max `100` entries)
5. `ActivityEvent[]` — bounded chronological log (max `500` entries)

Commits are also capped at `50` entries. The store persists atomically to `backend/data/state.json` (temp file + rename) so crashes don't corrupt state.

---

## D. Understand Every Important Feature

### 1. GitHub HTTPS Integration
- **What it does:** Connects to a remote GitHub HTTPS repository (currently `syed-imadulla/gitsync-config`, branch `main`, commit `8f1a159`) or a local Git config repo (`examples/sample-config-repo/`).
- **Why it's needed:** Demonstrates real Git as the source of truth rather than hardcoded fake data.
- **How it works internally:** `GitService` + `GitCommandRunner` run allowlisted `git` commands via `execFile` (`shell: false`), reading `gitsync.yaml` and `docker-compose.yml` strictly by committed SHA (`git show <sha>:<file>`), so uncommitted local edits never contaminate Desired State.
- **How to demonstrate:** Call `GET /api/git/status` or `POST /api/git/poll` and show `sourceType: "github"`, `connected: true`, and commit `8f1a159`.
- **Verification status:** **Live-verified** against public GitHub repo `syed-imadulla/gitsync-config`. Private-repo token auth (`GITHUB_TOKEN`) is unit-tested for redaction and header handling, **not** live-tested against a private repo.

### 2. YAML Configuration Validation
- **What it does:** Parses and validates `gitsync.yaml` and `docker-compose.yml` before they can ever touch Desired State or Docker.
- **Why it's needed:** Prevents broken configs, YAML bombs, secret leaks, or dangerous container settings from crashing or compromising the host.
- **How it works internally:** `yamlValidator.ts` enforces a `64 KB` limit, strict `core` schema, `uniqueKeys: true`, `maxAliasCount: 0` (blocks billion-laughs bombs), allowlisted Compose keys (`image`, `ports`, `environment`, `restart`, `depends_on`, `deploy`, `healthcheck`), localhost-only port bindings, env var key/count limits (`max 20`), and rejects secret-like env keys (`TOKEN`, `SECRET`, `PASSWORD`, `API_KEY`, etc.). It also rejects `privileged: true`, host network mode, and Docker socket mounts.
- **How to demonstrate:** Show unit test coverage in `gitIntegration.test.ts` (invalid YAML preserves previous valid state).
- **Verification status:** **Unit-tested & active** in live Git polling.

### 3. Desired vs Actual State
- **What it does:** Keeps what Git *asks for* strictly separate from what is *actually running*, showing field-level diffs (`added`, `removed`, `modified`).
- **Why it's needed:** Makes the core promise of GitOps immediately visible.
- **How it works internally:** `diffEngine.ts` computes normalized hashes and field diffs across version, replicas, env vars, and container status/health.
- **How to demonstrate:** Look at the Right Live Inspector (`DESIRED (GIT)` vs `RUNNING` and `Pending differences`).
- **Verification status:** **Verified** in both Simulation and Real Docker modes.

### 4. Git Commit Detection
- **What it does:** Detects when the configured branch moves to a new commit SHA and updates Desired State.
- **Why it's needed:** Starts the GitOps loop automatically when developers push changes.
- **How it works internally:** Polls at `pollIntervalMs` (`3000–60000 ms`, default `10000 ms`) or manually via `POST /api/git/poll`. Compares latest SHA against the last loaded SHA (or stays pinned if a rollback pin is active).
- **How to demonstrate:** Trigger `POST /api/git/poll` twice — first loads/checks commit, second confirms no-op.
- **Verification status:** **Live-verified** with both local Git repo (`v1.0.0 → v2.0.0`) and remote GitHub HTTPS (`8f1a159`).

### 5. Reconciliation & No-Op Guard
- **What it does:** Converges Actual State to Desired State — and skips deployment if they already match.
- **Why it's needed:** Prevents wasted restarts, downtime, and noisy deployment logs.
- **How it works internally:** Single-flight lock (`runExclusive`) returns `409 Conflict` on overlapping requests. If normalized Desired === Actual (and healthy), records `skipped` (`no_change`) and skips `docker compose up`.
- **How to demonstrate:** Click `3. Sync Now` twice — first deploys/updates; second logs *"No changes detected. Running app already matches Git (no-op)."*
- **Verification status:** **Verified** in unit tests, Simulation Mode, and Real Docker Mode.

### 6. Simulation Mode (Default)
- **What it does:** Runs the complete deterministic GitOps loop (`idle → detecting → diffing → reconciling → deploying → synced`) with zero Docker or credential requirements.
- **Why it's needed:** Guarantees reliable PBL demos even on laptops without Docker or internet, and lets you safely inject drift and failures.
- **How it works internally:** `SimulatorService` updates `ActualState` with `source: "simulated"` and uses the exact same `GitSyncStore`, FSM, diff engine, and SSE pipeline as Real Mode.
- **How to demonstrate:** Use `1. Version → 2. Commit Change → 3. Sync Now` and `Demo Tools`.
- **Verification status:** **Live-verified** (currently active mode).

### 7. Real Docker Mode
- **What it does:** Deploys the real `GitSync Sample App` (`examples/sample-app/`, non-root `node:24-alpine` container) using Docker Compose project `gitsync-demo` on `127.0.0.1:8080`.
- **Why it's needed:** Proves GitSync is not a fake animation — real Git commits actually deploy real containers.
- **How it works internally:** `RealReconciler` + `DockerService` run `docker compose config --quiet`, deploy `up -d`, then independently verify via `docker compose ps --format json` and an HTTP probe to `http://127.0.0.1:8080/version`. Actual State is **never** copied from Desired State.
- **How to demonstrate:** Switch via **Settings → Real Docker** (when Docker daemon is available), sync, and hit `http://127.0.0.1:8080/version`.
- **Verification status:** **Previously live-verified in Phase 5–6** (`v1.0.0 → v2.0.0 → v1.0.0`). *Currently backend health reports `mode: "simulation"`, `dockerConnected: false`.*

### 8. Continuous Drift Detection
- **What it does:** Periodically checks the live runtime against Desired State to catch unexpected changes.
- **Why it's needed:** Deployments aren't "fire and forget"; containers can crash or be stopped manually.
- **How it works internally:** `RealReconciler.runMonitorTick()` runs every `runtimeMonitorIntervalMs` (`5000–60000 ms`). Deduplicates repeated drift messages via `lastDriftKey` so logs don't spam. If Docker itself becomes unreachable, it reports `unknown` + error instead of falsely labeling it drift.
- **How to demonstrate:** In Real Mode, stop `web-app`; in Simulation Mode, click **Demo Tools → Inject Drift**.
- **Verification status:** **Live-verified** in Phase 6 (`docker stop web-app` detected as `drifted`).

### 9. Auto-Sync (OFF vs ON)
- **What it does:** Controls whether GitSync automatically fixes drift or only alerts the operator.
- **Why it's needed:** Real teams choose between observe-only safety (OFF) and automated convergence (ON).
- **How it works internally:** OFF = mark `drifted` and wait for human action. ON = automatically invoke `heal("auto")`, **bounded to max 2 consecutive attempts** (`autoHealAttempts < 2`) to prevent infinite crash loops.
- **How to demonstrate:** Toggle Auto-Sync in `Demo Tools` and inject drift in both states.
- **Verification status:** **Unit-tested & live-verified** in Phase 6.

### 10. Self-Healing
- **What it does:** Restores drifted or stopped containers back to the Git-defined Desired State.
- **Why it's needed:** Cuts manual recovery time and keeps uptime consistent.
- **How it works internally:** Mode-routed `POST /api/heal` calls `realReconciler.heal("manual")` in Real Mode or `simulator.heal()` in Simulation Mode, then re-verifies runtime health.
- **How to demonstrate:** After drift appears, click **Demo Tools → Self-Heal** (or enable Auto-Sync).
- **Verification status:** **Live-verified** in both Simulation and Real Docker modes.

### 11. Rollback & Git Revision Pinning
- **What it does:** Rolls back to a previous known-good deployment commit SHA without requiring `git push` permissions.
- **Why it's needed:** Fast, safe recovery while staying honest about what Git's branch HEAD says.
- **How it works internally:** `POST /api/rollback` strictly routes by `controller.mode` (never falls back to simulation!). In Real Mode (**Option A: Git revision pinning**), it reads config at the historical SHA, validates, deploys via Docker, verifies `/version`, and stores `pinnedCommitSha` so Auto-Sync doesn't immediately overwrite the rollback with the newer branch commit. `POST /api/git/unpin` resumes tracking the branch.
- **How to demonstrate:** Trigger Rollback (confirmation `alertdialog`), inspect pinned SHA, then unpin to resume tracking.
- **Verification status:** **Live-verified** in Phase 6 prerequisite (`v2.0.0 → 0fcb935 / v1.0.0 → unpin → v2.0.0`).

### 12. Server-Sent Events (SSE)
- **What it does:** Pushes live `SystemSnapshot` updates and `15s` heartbeats from backend to browser over one persistent HTTP stream (`GET /api/events`).
- **Why it's needed:** Every panel (top bar, architecture diagram, inspector, activity log) updates instantly in sync without polling spam.
- **How it works internally:** Express keeps open `text/event-stream` responses subscribed to `GitSyncStore`. Sends **full** bounded snapshots (`< 30 KB`) instead of fragile deltas so clients never drift out of sync.
- **How to demonstrate:** Open two browser tabs (or watch the UI while running `POST /api/git/poll` in a terminal) — both update instantly.
- **Verification status:** **Live-verified** across Phases 3–8 and remote GitHub polling.

### 13. Activity History
- **What it does:** Records every commit detection, reconcile, no-op skip, deploy, drift event, heal, rollback, and error.
- **Why it's needed:** Gives a clear audit trail for debugging and live demos.
- **How it works internally:** Capped at the latest `500` events in `GitSyncStore` and persisted atomically to `backend/data/state.json`.
- **How to demonstrate:** Click **Activity History →** at the bottom of the canvas or **Activity Log** in the left rail.
- **Verification status:** **Verified** in unit tests and live UI.

### 14. Security & Secret Protection
- **What it does:** Prevents command injection, secret leakage, path traversal, and unsafe container configs.
- **Why it's needed:** GitOps controllers touch both Git credentials and Docker — security cannot be bolted on later.
- **How it works internally:**
  - `execFile` with fixed argument arrays (`shell: false`) — zero `exec()` or `sh -c`.
  - `GITHUB_TOKEN` stays backend-only in `.env` (gitignored); never prefixed with `VITE_`; redacted from URLs/logs/errors.
  - Strict YAML/Compose allowlists + localhost-only port binding (`127.0.0.1:8080`).
  - Self-repo guard prevents GitSync from treating its own source code as the deployment config repo.
  - Browser never touches `/var/run/docker.sock`.
- **Verification status:** **Verified** via security grep (`0` violations), unit tests, and `npm audit --omit=dev` (`0` production vulnerabilities).

---

## E. Technology Stack (And Why Each Was Chosen)

| Layer | Technology | Role & Why We Chose It |
|-------|------------|------------------------|
| **Frontend UI** | React 19 + TypeScript | Component-based control center with strict compile-time safety across state snapshots. |
| **Build Tool** | Vite 6 | Fast dev server with `/api` proxy to Express and lean production bundles (`~423 kB` JS, `~24 kB` CSS). |
| **Styling** | Tailwind CSS v4 + CSS tokens | Rapid, consistent styling locked to our warm-dark editorial palette (`#1A1816`, `#D6744A`, `#F2ECE6`). |
| **Motion & Icons** | Framer Motion 12 + Lucide React | State-driven transitions on the custom 5-node isometric SVG (respects `prefers-reduced-motion`). No heavy graph library needed for 5 fixed nodes. |
| **Backend API** | Node.js + Express 5 + TypeScript | Lightweight REST command endpoints + SSE streaming with shared domain types. |
| **YAML Parsing** | `yaml` (`2.9.1`) | Supports `parseDocument` with strict mode, duplicate-key rejection, and `maxAliasCount: 0`. |
| **Real-Time Sync** | Server-Sent Events (SSE) | Unidirectional server→client pushes match GitOps telemetry cleanly; simpler than WebSockets. |
| **Persistence** | Atomic JSON (`backend/data/state.json`) | Zero native addon issues, crash-safe temp-file rename, easy to inspect for a PBL project. |
| **GitOps Runtime** | Git / GitHub HTTPS + Docker Compose v2 | Real source of truth + real container deployment using `child_process.execFile`. |
| **Testing** | Vitest 3 + ESLint 9 + Playwright (QA) | Fast TypeScript unit/integration tests (`29/29`), static linting, and real multi-viewport browser checks. |

---

## F. Important Technical Questions (Understand the "Why")

1. **Why SSE instead of polling from the frontend?**  
   Data flow is mostly one-way (backend pushes state changes to dashboard). SSE runs over standard HTTP, auto-reconnects natively in browsers, needs no WebSocket framing overhead, and pushes snapshots immediately on state transitions. Commands still use normal REST `POST` calls.

2. **Why is Git the source of truth (and why a separate repo)?**  
   Git gives version history, commit SHAs, accountability, and easy rollbacks. Keeping `gitsync-config` separate from `GitSync.git` prevents application code commits from accidentally triggering deployment loops — and matches real-world GitOps best practices.

3. **What happens when GitHub is unavailable?**  
   `GitService` records the connection error on `GitSourceStatus` and preserves the **last valid** Desired State in `GitSyncStore`. It never overwrites state with empty data or silently switches to Simulation Mode.

4. **How does GitSync detect drift?**  
   In Real Mode, `RealReconciler.runMonitorTick()` runs every `runtimeMonitorIntervalMs` (`5–60s`), inspects actual containers via `docker compose ps --format json` and `/version`, and compares them against Desired State using `diffEngine.ts`.

5. **How does it avoid unnecessary deployments?**  
   The **no-op guard** normalizes Desired and Actual State (version, replicas, env/config hash, container health). If they match, reconciliation records `skipped` (`no_change`) and does not call `docker compose up`.

6. **How does rollback work without pushing to GitHub?**  
   **Git revision pinning:** GitSync checks out config from the verified historical commit SHA (read-only), validates and deploys it through Docker, verifies `/version`, and saves `pinnedCommitSha`. Auto-Sync won't jump back to branch HEAD until the user explicitly calls `POST /api/git/unpin`. This avoids giving GitSync write/push credentials.

7. **How do we prevent malicious YAML or command injection?**  
   Two layers: (a) `yamlValidator.ts` blocks files > 64 KB, duplicate keys, YAML aliases (`maxAliasCount: 0`), secret env keys, unsafe ports, and disallowed Compose keys (`privileged`, host mounts, Docker socket); (b) `GitCommandRunner` and `DockerCommandRunner` use `execFile` with fixed argument arrays and `shell: false`.

8. **Why do Simulation and Real Docker modes exist?**  
   Simulation Mode guarantees a fast, zero-credential, repeatable demo with controlled failure/drift injection. Real Docker Mode proves genuine Git-to-container deployment. Mode separation is strict: **zero hidden fallbacks**.

9. **What happens when Docker is unavailable?**  
   If `docker.checkAvailability()` fails, `RealReconciler` marks `dockerConnected: false`, `syncStatus: "unknown"`, and surfaces the real error message — it does **not** confuse an unreachable daemon with application drift and does **not** silently fall back to Simulation Mode.

---

## G. Glossary & Viva One-Liners

| Term | Memorizable Definition |
|------|------------------------|
| **GitOps** | Using Git as the single source of truth for automated deployments and recovery. |
| **Desired State** | What `gitsync.yaml` + `docker-compose.yml` in Git say should be running. |
| **Actual State** | What is truly running right now (observed, never assumed). |
| **Reconciliation** | Comparing Desired vs Actual and applying only what's needed to converge. |
| **No-Op Guard** | Skipping deployment when Actual already matches Desired. |
| **Drift** | Unexpected runtime change that diverges from Git. |
| **Self-Healing** | Automatically restoring a drifted runtime back to Git's Desired State. |
| **Revision Pinning** | Holding deployment at a verified historical commit SHA without `git push`. |
| **FSM (State Machine)** | Strict allowed phase sequence (`idle → detecting → diffing → reconciling → deploying → synced`). |
| **Single-Flight Lock** | Preventing two deployments from running at the same time (`409 Conflict`). |
| **SSE** | Server-Sent Events — live one-way HTTP stream from backend to browser. |
| **`execFile` (`shell: false`)** | Running Git/Docker commands directly without a shell to block injection. |
| **Atomic Write** | Writing state to a temp file and renaming it so crashes never corrupt `state.json`. |

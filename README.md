# GitSync — Interactive GitOps Control Center

> **One Repository. One Source of Truth. Automated Deployments.**

GitSync is a Project-Based Learning (PBL) interactive GitOps platform that demonstrates how a Git repository drives application and infrastructure deployments through continuous reconciliation, drift detection, self-healing, and verified rollback.

## Visual Showcase & User Guide
See the single-page 16:9 visual pitch, annotated dashboard screenshot, operating guide, and 4–5 minute judge walkthrough:

![GitSync Visual Pitch & User Guide](docs/showcase/GITSYNC_SHOWCASE.png)

- Editable HTML source: [`docs/showcase/GITSYNC_SHOWCASE.html`](docs/showcase/GITSYNC_SHOWCASE.html)
- Standalone PNG export: [`docs/showcase/GITSYNC_SHOWCASE.png`](docs/showcase/GITSYNC_SHOWCASE.png)

## Project Status
**All Phases 0–8 Complete — Ready for PBL Submission.**  
Core capabilities implemented and verified (`29/29` automated tests, strict TypeScript, ESLint, production build, `0` production `npm audit` vulnerabilities):

- **Single-source-of-truth state:** One backend `GitSyncStore` streaming full `SystemSnapshot` payloads over Server-Sent Events (`GET /api/events`) with atomic JSON persistence.
- **5-stage interactive isometric architecture:** `Git → Controller → Compare → Deploy → Running App` reacting directly to backend FSM phases.
- **Simulation Mode (Default):** Zero-credential deterministic demo (`1. Version → 2. Commit Change → 3. Sync Now` + `Demo Tools` for Drift, Self-Heal, Failure Injection, Rollback, Reset).
- **Real Git & YAML Integration:** Polls local Git repositories (and validates HTTPS GitHub URLs + backend-only `GITHUB_TOKEN`), reads strictly by committed SHA, enforces strict YAML/Compose allowlists, and blocks secret-like env keys.
- **Real Docker Compose Deployments:** Validates via `docker compose config --quiet`, builds the non-root `node:24-alpine` sample app (`examples/sample-app/`), deploys project `gitsync-demo` (`127.0.0.1:8080`), and verifies container health + HTTP `/version` before reporting success.
- **Continuous Drift Detection & Self-Healing:** Periodic runtime monitor (`runtimeMonitorIntervalMs`), deduplicated drift events, Auto-Sync OFF (flag only) vs ON (bounded auto-heal, max 2 consecutive attempts), and mode-routed `POST /api/heal`.
- **Verified Real-Mode Rollback:** Mode-routed `POST /api/rollback` with confirmation dialog and **Git revision pinning** (`pinnedCommitSha` + `POST /api/git/unpin` to resume branch tracking). No `git push` permissions are required.

## Architecture Overview
```text
Git Repo (gitsync.yaml + docker-compose.yml)
  → GitService (SHA-locked read + strict YAML validator)
  → GitSyncStore (Desired State vs observed Actual State + diff engine)
  → RealReconciler / SimulatorService (FSM + single-flight lock)
  → DockerService (execFile, Compose validation, up -d, ps/inspect, /version probe)
  → SSE (/api/events) → React Dashboard
```

## Quick Start

### Prerequisites
- Node.js `v22+` / `v24` (verified on `v24.22.1`) and npm
- Git (verified on `2.53.0`)
- Docker Engine + Docker Compose v2 (required only for **Real Deployment Mode**; Simulation Mode needs neither)

### 1. Install & Configure
```bash
npm install
cp .env.example .env
```
By default, `.env.example` sets:
```env
HOST=127.0.0.1
PORT=3000
GITSYNC_REPO_PATH=./examples/sample-config-repo
GITSYNC_REPO_BRANCH=main
GITSYNC_POLL_INTERVAL_MS=10000
# Optional for private HTTPS GitHub repos (backend only — never commit):
# GITSYNC_REPO_URL=https://github.com/<owner>/<repo>.git
# GITHUB_TOKEN=
```

### 2. Bootstrap the Sample GitOps Config Repo (for Real Mode)
```bash
node scripts/bootstrap-sample-repo.mjs
```
Creates an isolated, gitignored standalone repository at `examples/sample-config-repo/` from [`examples/sample-config-template/`](examples/sample-config-template/).

### 3. Run GitSync
```bash
make dev
# or: npm run dev
```
- **Frontend:** `http://localhost:5173` (proxies `/api` → `http://127.0.0.1:3000`)
- **Backend API:** `http://127.0.0.1:3000/api/health`
- **Sample App (when deployed in Real Mode):** `http://127.0.0.1:8080` (`/`, `/health`, `/version`)
- **Safe manual stack teardown:** `docker compose -p gitsync-demo down`

### Available Commands
| Command | Purpose |
|---------|---------|
| `make dev` / `npm run dev` | Start backend + frontend together with hot reload |
| `npm run build` | Compile backend (`tsc`) and build frontend (`vite build`) |
| `npm run typecheck` | Run strict `tsc --noEmit` in both workspaces |
| `npm run lint` | Run ESLint across `frontend/`, `backend/`, and `scripts/` |
| `npm test` | Run Vitest unit & integration suite (`29` tests) |

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Framer Motion, Lucide React
- **Backend:** Node.js, Express 5, TypeScript, `yaml`, Server-Sent Events (SSE), Atomic JSON persistence
- **DevOps:** Git, GitHub HTTPS (optional), Docker, Docker Compose v2, `execFile` (`shell: false`)

## Documentation Index
- **Planning (`.planning/`):** [`PROJECT.md`](.planning/PROJECT.md), [`REQUIREMENTS.md`](.planning/REQUIREMENTS.md), [`ROADMAP.md`](.planning/ROADMAP.md), [`STATE.md`](.planning/STATE.md)
- **Specs (`docs/`):** [`ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`API_CONTRACT.md`](docs/API_CONTRACT.md), [`DATA_MODEL.md`](docs/DATA_MODEL.md), [`UI_SPEC.md`](docs/UI_SPEC.md), [`SECURITY.md`](docs/SECURITY.md), [`TEST_PLAN.md`](docs/TEST_PLAN.md), [`DECISIONS.md`](docs/DECISIONS.md), [`SKILLS_USAGE.md`](docs/SKILLS_USAGE.md)

## Known Limitations & Testing Scope
- **Educational PBL scope:** Demonstrates GitOps control-loop principles with Docker Compose — not a production multi-tenant Kubernetes/Argo CD replacement.
- **Local Git vs remote GitHub:** Local Git repository polling and Docker Compose deployments (`gitsync-demo`) are live-verified. Remote GitHub HTTPS URL validation and token redaction are unit-tested, but a live authenticated remote GitHub repository test was not executed (no remote credentials configured).
- **Dependency audit:** `npm audit --omit=dev` reports **`0` production vulnerabilities**. Three dev-only notices remain under `vitest` (`tinypool`, `@vitest/mocker`); left unchanged to avoid breaking upgrades.
- **Host port note:** Host port `6379` is commonly occupied by existing Redis instances, so `redis` in the sample Compose stack stays internal-only while `web-app` binds strictly to `127.0.0.1:8080:8080`.
- **Docker-unavailable testing:** Tested with mocked daemon-unavailable responses rather than stopping the shared host Docker daemon.

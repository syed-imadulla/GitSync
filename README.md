# GitSync — Interactive GitOps Control Center

> **One Repository. One Source of Truth. Automated Deployments.**

GitSync is a Project-Based Learning (PBL) interactive GitOps platform that demonstrates how a Git repository drives application and infrastructure deployments through continuous reconciliation, drift detection, and self-healing.

## Operating Modes
- **Simulation Mode (Default):** Full deterministic GitOps lifecycle (commit → detect → diff → reconcile → deploy → drift → self-heal → fail → rollback) with zero credentials or Docker required. Explicitly labeled `SIMULATED`.
- **Real Deployment Mode:** Monitors a configured Git/GitHub configuration repository, validates YAML & Docker Compose manifests, applies safe deployments via Docker Compose, inspects live containers, and detects real runtime drift.

## Status
**Phase 6 (Continuous Reconciliation, Drift Detection & Self-Healing) — Complete.**  
Continuous Docker runtime monitoring (`runtimeMonitorIntervalMs`), deduplicated drift detection, Auto-Sync bounded self-healing, mode-routed `POST /api/heal` and `POST /api/rollback` (with Git revision pinning and confirmation UI), and Simulation Mode are all live and verified. QA/polish follows in Phase 7.

### Sample App & Safe Teardown
- Sample app: `examples/sample-app/` (non-root `node:24-alpine`, `GET /`, `/health`, `/version`)
- Live localhost URL when deployed: `http://127.0.0.1:8080`
- Safe manual teardown: `docker compose -p gitsync-demo down`

### Bootstrap the Sample GitOps Config Repo
```bash
node scripts/bootstrap-sample-repo.mjs
```
This creates an isolated, gitignored standalone repository at `examples/sample-config-repo/` from the tracked `examples/sample-config-template/` directory. Set `GITSYNC_REPO_PATH=./examples/sample-config-repo` (or `GITSYNC_REPO_URL=https://github.com/<owner>/<repo>.git` + optional backend-only `GITHUB_TOKEN`) in `.env`.

## Development Setup
```bash
cp .env.example .env   # optional for Phase 1
npm install
npm run dev            # starts backend (127.0.0.1:3000) + frontend (localhost:5173)
```

### Ports & Health Endpoint
- Frontend dev server: `http://localhost:5173` (proxies `/api` → `http://127.0.0.1:3000`)
- Backend API server: `http://127.0.0.1:3000`
- Health check: `GET /api/health` → `{ "status": "ok", "mode": "simulation", "dockerConnected": false, "gitConnected": false, "uptimeSec": <n> }`

### Available Commands
| Command | Purpose |
|---------|---------|
| `npm run dev` | Start backend + frontend together with hot reload |
| `npm run build` | Compile backend (`tsc`) and build frontend (`vite build`) |
| `npm run typecheck` | Run strict `tsc --noEmit` in both workspaces |
| `npm run lint` | Run ESLint across `frontend/` and `backend/` |
| `npm test` | Run Vitest unit/smoke test suite |

## Documentation Index
### Planning (`.planning/`)
- [`PROJECT.md`](.planning/PROJECT.md) — Vision, scope, goals, non-goals, PBL objectives
- [`REQUIREMENTS.md`](.planning/REQUIREMENTS.md) — Functional & non-functional requirements, acceptance criteria
- [`ROADMAP.md`](.planning/ROADMAP.md) — Phases 0–8 plan, dependencies, gates
- [`STATE.md`](.planning/STATE.md) — Authoritative current phase, decisions, risks

### Architecture & Specs (`docs/`)
- [`ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System architecture, state flow, GitOps FSM, dual modes
- [`UI_SPEC.md`](docs/UI_SPEC.md) — Warm-dark terracotta/cream design tokens & dashboard layout
- [`DATA_MODEL.md`](docs/DATA_MODEL.md) — Canonical TypeScript interfaces for state, diff, records, events
- [`API_CONTRACT.md`](docs/API_CONTRACT.md) — REST endpoints, SSE event stream, validation rules
- [`TEST_PLAN.md`](docs/TEST_PLAN.md) — Unit, integration, E2E, and security test matrix
- [`SECURITY.md`](docs/SECURITY.md) — Secret handling, Git/Docker execution safety, YAML gates
- [`SKILLS_USAGE.md`](docs/SKILLS_USAGE.md) — Verified capabilities & status of `gsd-core`, `graphify`, `gravitas`, `ponytail`
- [`DECISIONS.md`](docs/DECISIONS.md) — Architecture Decision Records (ADRs)

## Verified Local Environment
- Node.js `v24.22.1` / npm `12.2.2`
- Git `2.53.0`
- Docker `29.1.3` / Docker Compose `v2.40.3+ds1-0ubuntu1`
- Python `3.14.4`
- Graphify `0.9.130`

## Planned Stack
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide React
- **Backend:** Node.js, Express, TypeScript, Server-Sent Events (SSE), Atomic JSON persistence
- **DevOps:** Git, GitHub, Docker, Docker Compose, YAML

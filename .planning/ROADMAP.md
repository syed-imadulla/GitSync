# GitSync — Development Roadmap

> Current Phase: **Phase 7 (Complete — awaiting review to begin Phase 8)**

| Phase | Name | Primary Deliverable | Depends On | Status |
|-------|------|---------------------|------------|--------|
| 0 | Discovery, Analysis & Project Setup | `.planning/*`, `docs/*`, `README.md`, Git init | — | Complete |
| 1 | Project Foundation | Monorepo skeleton (`frontend/`, `backend/`, `examples/`), TS/Vite/Tailwind, lint, test runner, `.env.example` | Phase 0 | Complete |
| 2 | Complete Dashboard UI | Single-page warm-dark control center with Top Bar, Explorer, Isometric Architecture SVG, Live Inspector, Simulator Bar, Activity Timeline | Phase 1 | Complete |
| 3 | Shared State & Simulation Engine | Backend GitOps state machine, diff engine, SSE event stream, deterministic simulation endpoints, full UI state sync | Phase 2 | Complete |
| 4 | GitHub / Git Integration | Real Git service (local/GitHub remote), branch/commit reader, YAML parser & validator, desired-state polling | Phase 3 | Complete |
| 5 | Docker Deployment Integration | Sample app + Compose stack, safe Docker Compose runner, container inspector, real deployment outcome tracking | Phase 4 | Complete |
| 6 | Reconciliation, Drift Detection & Self-Healing | Continuous loop, runtime drift detection, no-op guard, safe self-healing, controlled rollback, error recovery | Phase 5 | Complete |
| 7 | Integration, QA & Polish | E2E tests (Sim + Real), failure/rollback/drift verification, responsive & a11y audit, security check, `ponytail-audit` cleanup | Phase 6 | Complete |
| 8 | PBL Submission | Final docs, abstract, architecture diagrams, screenshots, demo script, viva Q&A, polished README | Phase 7 | Pending |

## Phase Details & Completion Gates

### Phase 0: Discovery, Analysis & Project Setup
- Inspect workspace, toolchain, skills (`gsd-core`, `graphify`, `gravitas`, `ponytail`), and UI reference screenshots.
- Produce `.planning/*`, `docs/*`, and root `README.md`.
- **Gate:** All planning/architecture docs internally consistent; Phase 0 committed cleanly; stop and await approval.

### Phase 1: Project Foundation
- Create root `package.json` (npm workspaces or simple scripts for `frontend/` and `backend/`), TypeScript configs, Tailwind CSS v4, Express server scaffold with `/api/health`, Vitest test setup, ESLint/formatting, and `.env.example`.
- **Gate:** `npm run dev` boots frontend + backend; `GET /api/health` returns OK; sample unit test & build pass.

### Phase 2: Complete Dashboard UI
- Implement design tokens from `docs/UI_SPEC.md` and build the complete single-page layout matching the OS Visualized reference language:
  - Top bar, left resource explorer, central custom isometric SVG architecture diagram (5 interactive nodes + animated connectors), right live inspector (Desired vs Actual), bottom simulator/controls strip, collapsible/tabbed activity timeline.
- Wire UI to typed view-models / temporary read-only stub contract ready for Phase 3 SSE hookup.
- **Gate:** Visually verified in browser at desktop & narrow widths; zero console errors; responsive and keyboard-accessible.

### Phase 3: Shared State & Simulation Engine
- Implement single backend `GitSyncStore` + deterministic finite state machine (`idle` → `detecting` → `diffing` → `reconciling` → `deploying` → `synced` / `drifted` / `failed` / `healing` / `rolling_back`).
- Implement SSE endpoint (`GET /api/events`) and simulation REST endpoints.
- Remove any UI stub state so all dashboard panels derive purely from streamed backend state.
- **Gate:** Commit → detect → reconcile → deploy → drift → self-heal → failed deploy → rollback all work deterministically in Simulation Mode and pass automated unit/API tests.

### Phase 4: GitHub / Git Integration
- Create `examples/sample-config-repo/` (initialized with valid `docker-compose.yml` + `gitsync.yaml`).
- Implement safe Git adapter (supports local repo path or GitHub HTTPS URL with optional `GITHUB_TOKEN` env var), commit history reader, YAML parser/validator (strict schema + path allowlist).
- **Gate:** Editing & committing in the sample config repo updates Desired State and triggers change detection in the dashboard without leaking secrets.

### Phase 5: Docker Deployment Integration
- Add minimal sample application (e.g., lightweight Node/Nginx versioned service + Redis/health endpoint) under `examples/`.
- Implement safe Docker Compose wrapper (`execFile` with fixed args, allow-listed directory, `docker compose config` validation before `up -d`).
- Inspect real container state via `docker compose ps --format json`.
- **Gate:** A real Git config change triggers a real Docker Compose deployment and updates Actual State in the Live Inspector.

### Phase 6: Reconciliation, Drift Detection & Self-Healing
- Implement continuous reconciliation loop with auto-sync toggle, configurable poll interval, and idempotent no-op guard (skip deploy when Desired === Actual).
- Detect real runtime drift (e.g., stopped container or altered version/replicas), trigger self-healing back to Git state, and support controlled rollback to prior Git commit.
- **Gate:** Stopping a container or introducing drift is detected, visualized on the architecture diagram, logged, and automatically healed (or flagged when auto-sync is off).

### Phase 7: Integration, QA & Polish
- Execute full `docs/TEST_PLAN.md` matrix in both Simulation and Real modes.
- Run `ponytail-audit` and security checklist against `docs/SECURITY.md`.
- Fix bugs, prune dead code, verify responsive layouts and reduced-motion accessibility.
- **Gate:** All critical scenarios pass cleanly with documented test output.

### Phase 8: PBL Submission
- Produce final PBL report materials (abstract, objectives, architecture diagrams, implementation summary, test evidence, demo script, viva Q&A).
- Capture final presentation screenshots and finalize `README.md`.
- **Gate:** Turnkey setup, live demo verified, submission pack complete.

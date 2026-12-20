# GitSync — Project State

- **Last Updated:** 2026-12-20
- **Current Phase:** Phase 8 — Visual Pitch & User Guide (PBL Showcase)
- **Phase Status:** Complete (all Phases 0–8 complete; 1920×1080 HTML + PNG verified with 0 console errors/warnings)
- **Next Action:** Present GitSync using `docs/showcase/GITSYNC_SHOWCASE.png` (or `.html`).

## Progress Summary
| Phase | Status | Commit |
|-------|--------|--------|
| 0. Discovery, Analysis & Setup | Complete | `eec8996` |
| 1. Project Foundation | Complete | `309ec5d` |
| 2. Complete Dashboard UI | Complete | `c8ca544` |
| 3. Shared State & Simulation Engine | Complete | `5f7f499` |
| 4. GitHub / Git Integration | Complete | `c4aa434` |
| 5. Docker Deployment Integration | Complete | `055a01c` |
| 6. Reconciliation, Drift & Self-Healing | Complete | `36fbfe2` (prereq `2cff2fd`) |
| 7. Integration, QA & Polish | Complete | `f40dee0` |
| 8. Visual Pitch & User Guide | Complete | Phase 8 commit |
| 2. Complete Dashboard UI | Pending | — |
| 3. Shared State & Simulation Engine | Pending | — |
| 4. GitHub Integration | Pending | — |
| 5. Docker Deployment Integration | Pending | — |
| 6. Reconciliation, Drift & Self-Healing | Pending | — |
| 7. Integration, QA & Polish | Pending | — |
| 8. PBL Submission | Pending | — |

## Key Decisions (Locked for Phase 0)
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + Framer Motion + Lucide React.
- **Backend:** Node.js + Express + TypeScript (running on Node `v24.22.1`).
- **Real-time transport:** Server-Sent Events (SSE) — unidirectional server→client pushes match GitSync's architecture with minimal complexity; commands use standard REST.
- **Architecture diagram:** Custom handcrafted isometric SVG + Framer Motion (no heavy graph library needed for 5 fixed interconnected nodes).
- **Persistence:** Append-safe JSON state/history file (`backend/data/state.json`, gitignored) — zero native addon compilation risk, atomic temp-file rename writes, trivial to inspect for a PBL project. (Can upgrade to SQLite only if query volume ever warrants it.)
- **Git & Docker safety:** `child_process.execFile` (never shell interpolation), allow-listed repo path, strict YAML validation, `docker compose config` check before deploy, secrets only via env vars.
- **Operating modes:** Explicit `simulation` | `real` mode switch; zero hidden fallbacks (if real mode fails, show real error clearly rather than silently pretending it simulated).

## Verified Skill Status
- `gsd-core` (`1.14.0`): Installed at `~/.gemini/antigravity/gsd-core/`. Named subagents not installed; using inline workflow.
- `graphify` (`0.9.130`): Installed globally (CLI + skill + `gsd-graphify`). Initial code graph built in `graphify-out/` (733 nodes, 856 edges, 46 communities; includes `.agents/`).
- `gravitas`: Installed locally in workspace at `.agents/skills/gravitas/SKILL.md` (added between Phase 0 and Phase 1; untracked in Git — left untouched). Its 6 reliability invariants are followed manually.
- `ponytail`: Installed globally and active via user rules. Phase 1 `ponytail-review` completed (no must-fix issues).

## Phase 2 Verification Evidence
- `npm run typecheck`: PASS (`backend` + `frontend`, strict TS)
- `npm run lint`: PASS (`eslint .`, 0 errors, 0 warnings)
- `npm test`: PASS (`3` test files, `9/9` tests in `1.34s`)
- `npm run build`: PASS (`backend` tsc + `frontend` Vite `dist/` in `3.39s`)
- Playwright MCP browser verification:
  - `1440x900`: Full 3-column layout, 5-node isometric SVG, top bar, Desired vs Actual inspector, bottom simulator strip verified visually; caught & fixed SVG label spacing, `2 diff` pill position, inspector header wrapping, and `/favicon.ico` 404 → **0 errors, 0 warnings**.
  - `768x1024`: Responsive tablet layout verified visually — clean collapse to drawer triggers.
  - `390x844`: Verified mobile drawer triggers and scrollable simulator/SVG; updated SVG container to `justify-start md:justify-center`.
  - Not individually screenshotted: `1280px`, `1024px`, `360px` (covered by Tailwind breakpoints).

## Known Risks
1. **Docker permission/daemon variability on demo laptops:** Mitigated by keeping Simulation Mode as the zero-dependency default while Real Mode is validated against the reachable Docker `29.1.3` daemon.
2. **GitHub rate limits / offline demos:** Mitigated by supporting a local bare/working Git config repo in Real Mode as well as GitHub HTTPS remotes.
3. **Config repo vs app repo confusion:** Mitigated by placing the sample GitOps config repo in `examples/sample-config-repo/` (or an external configured path) strictly separated from GitSync's own `.git`.
4. **Isometric SVG polish effort:** Mitigated by designing a modular set of 5 reusable isometric SVG node components directly derived from the OS Visualized color tokens.

## Phase 6 Prereq Verification Evidence (Real-Mode Rollback Routing)
- `POST /api/rollback` now routes strictly by `controller.mode` (`simulation` → `simulator.rollback()`, `real` → `realReconciler.rollback()`), rejecting unsupported modes with `409 MODE_ERROR`.
- Implemented **Option A: Git revision pinning** (`pinnedCommitSha` on `GitSourceStatus` + `POST /api/git/unpin`).
- `npm test`: **26/26 PASS** (7 test files, including [rollbackRouting.test.ts](file:///home/syed-imadulla/Desktop/devops/backend/src/services/docker/rollbackRouting.test.ts)).
- Live Docker rollback proof: `v2.0.0` → rollback to `0fcb935` (`v1.0.0`) → `/version` returned `1.0.0`, poll stayed pinned while tracking `latestSha=7322680`, unpin resumed `v2.0.0`.

## Pending Work
- None. All planned phases (0–8) are complete.

## Phase 8 Verification Evidence
- Deliverables: `docs/showcase/GITSYNC_SHOWCASE.html` (source) + `docs/showcase/GITSYNC_SHOWCASE.png` (`1920×1080` export) + `docs/showcase/dashboard-live.png` (fresh `1440×900` UI capture).
- Playwright visual verification: rendered at exact `1920×1080`, fixed row height sum (`996px + 84px = 1080px`), Mini-box clipping, SVG feedback pill width, callout pin positions, and added inline SVG favicon → **0 console errors, 0 warnings**.
- Phase 7 carry-forward check: recaptured `360×780` mobile view (header no longer truncates `GitSync`); left dev-only `vitest` audit notices unchanged (0 production vulnerabilities); remote GitHub HTTPS live test remains deferred (no configured remote token).

## Phase 7 QA Verification Evidence
- `npm run typecheck`: PASS (`backend` + `frontend`, strict TS)
- `npm run lint`: PASS (`eslint .`, 0 errors, 0 warnings)
- `npm test`: PASS (`8` test files, `29/29` tests in `1.91s`)
- `npm run build`: PASS (`backend` tsc + `frontend` Vite `dist/` in `3.40s`: CSS `23.50 kB`, JS `422.72 kB`)
- Security grep (`exec(`, `execSync(`, `sh -c`, `shell: true`, `VITE_*TOKEN`): **0 violations**; `GITHUB_TOKEN` referenced only in backend env read + safe error hint.
- Dependency audit: **`npm audit --omit=dev`: 0 vulnerabilities**; 3 dev-only notices under `vitest` (`tinypool`, `@vitest/mocker`) documented without running `--force`.
- Ponytail debt (`shortcut:` / `ponytail:` comments): **0 items**.
- Playwright responsive QA (`http://127.0.0.1:5173`): captured `1440px`, `1280px`, `1024px`, `360px` (plus `768px`/`390px` from Phases 2–3); **0 console errors, 0 warnings**. Fixed `360px` `GitSync` header truncation (`hidden min-[400px]:inline`).
- Graphify (`0.9.130`): `1066` nodes, `1854` edges, `66` communities; single authoritative `GitSyncStore` confirmed.

## Phase 6 Verification Evidence
- `npm run typecheck`: PASS (`backend` + `frontend`, strict TS)
- `npm run lint`: PASS (`eslint .`, 0 errors, 0 warnings)
- `npm test`: PASS (`8` test files, `29/29` tests in `2.32s`) — includes [driftHealing.test.ts](file:///home/syed-imadulla/Desktop/devops/backend/src/services/docker/driftHealing.test.ts) (Auto-Sync OFF/ON, event deduplication, Docker-unavailable vs drift, `runtimeMonitorIntervalMs` validation, mode-routed `/api/heal`, `/api/simulate/heal` blocked in Real Mode) and [rollbackRouting.test.ts](file:///home/syed-imadulla/Desktop/devops/backend/src/services/docker/rollbackRouting.test.ts).
- `npm run build`: PASS (`backend` tsc + `frontend` Vite `dist/` in `3.61s`).
- Live Docker Compose E2E (`gitsync-demo`, `127.0.0.1:8080`):
  - Stopped `web-app` → monitor detected `drifted` (`Service "web-app" is stopped.`) while `Auto-Sync OFF` left container exited.
  - Called `POST /api/heal` → `200 synced` (`"Your application has been restored."`), `/version` & `/health` returned `1.0.0` `ok`.
  - Follow-up monitor tick returned `synced`, `drift=false`.

## Phase 5 Verification Evidence
- `npm run typecheck`: PASS (`backend` + `frontend`, strict TS)
- `npm run lint`: PASS (`eslint .`, 0 errors, 0 warnings)
- `npm test`: PASS (`6` test files, `24/24` tests in `1.81s`) — includes `resolveAppRootDir`, Docker CLI allowlist security checks, NDJSON/JSON-array `compose ps` parser, container state/health/version mapping, plus all Phase 1–4 tests.
- `npm run build`: PASS (`backend` tsc + `frontend` Vite `dist/` in `2.55s`).
- Live Docker Compose E2E (`gitsync-demo`, Docker `29.1.3`, Compose `v2.40.3`):
  1. Polled real Git `v1.0.0` → enabled Real Mode (`200`, `mode=real`, `actual.source=docker`)
  2. Deployed `gitsync-web-app:1.0.0` → `200 synced`, `/version` returned `{"application":"GitSync Sample App","version":"1.0.0"}`
  3. Repeated reconcile → `skipped` (no-op guard)
  4. Committed real Git `v2.0.0` → polled `out_of_sync` → deployed `gitsync-web-app:2.0.0` → `200 synced`, `/version` returned `2.0.0`, `/health` returned `ok`.

## Phase 4 Verification Evidence
- `npm run typecheck`: PASS (`backend` + `frontend`, strict TS)
- `npm run lint`: PASS (`eslint .`, 0 errors, 0 warnings)
- `npm test`: PASS (`5` test files, `20/20` tests in `1.70s`) — includes URL/branch validation, token redaction, self-repo guard, strict YAML/duplicate-key/privileged/secret-env/version-mismatch checks, real temp Git repo SHA polling, uncommitted-edit isolation, invalid-YAML state preservation, and `409 MODE_ERROR` guard on simulated commits while Git is authoritative.
- `npm run build`: PASS (`backend` tsc + `frontend` Vite `dist/` in `2.44s`: CSS `23.44 kB`, JS `418.88 kB`).
- Standalone sample repo bootstrapped via `node scripts/bootstrap-sample-repo.mjs` (`45c232f`, gitignored from main repo).

## Phase 3 Verification Evidence
- `npm run typecheck`: PASS (`backend` + `frontend`, strict TS)
- `npm run lint`: PASS (`eslint .`, 0 errors, 0 warnings)
- `npm test`: PASS (`4` test files, `16/16` tests in `1.36s`) — FSM, diff engine, full commit→reconcile→no-op→drift→heal→fail→rollback→reset lifecycle, single-flight `409`, atomic JSON persistence + corrupt-file recovery, real-mode `409 MODE_ERROR`, SSE initial + live broadcast, and frontend live UX tests.
- `npm run build`: PASS (`backend` tsc + `frontend` Vite `dist/` in `3.14s`: CSS `23.40 kB`, JS `416.72 kB`).
- Playwright MCP live SSE verification (`http://localhost:5174`, backend `127.0.0.1:3000`):
  - Clean startup at `v1.0.0` (`"Everything is running smoothly."`, `0` errors / `0` warnings).
  - Clicked `2. Commit Change` → live SSE updated to `out_of_sync` (`"Your application needs an update."`, `2 diff`, `rev #2`).
  - Clicked `3. Sync Now` → live SSE stepped FSM back to `synced` at `v1.1.0`.
  - Opened `Demo Tools` drawer cleanly (`Auto-Sync`, `Inject Drift`, `Self-Heal`, `Simulate Next Failure`, `Rollback`, `Reset Demo`).

# GitSync — Project State

- **Last Updated:** 2026-12-20
- **Current Phase:** Phase 0 — Discovery, Analysis & Project Setup
- **Phase Status:** Complete (awaiting review to begin Phase 1)
- **Next Action:** Review Phase 0 deliverables, then explicitly authorize Phase 1.

## Progress Summary
| Phase | Status | Commit |
|-------|--------|--------|
| 0. Discovery, Analysis & Setup | Complete | Phase 0 initial commit |
| 1. Project Foundation | Pending | — |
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
- `graphify` (`0.9.130`): Installed globally (CLI + skill + `gsd-graphify`). Deferred initial code graph build until Phase 1+ creates source files (docs-only repo today).
- `gravitas`: NOT installed in Antigravity global skills or on PATH. Local repo exists at `/home/syed-imadulla/Desktop/FLOVA/Gravitas`. Its 6 reliability invariants are adopted manually as engineering discipline.
- `ponytail`: Installed globally and active via user rules (lazy senior dev mode, YAGNI, shortest working diff, tests for non-trivial logic, `ponytail-review` / `ponytail-audit`).

## Known Risks
1. **Docker permission/daemon variability on demo laptops:** Mitigated by keeping Simulation Mode as the zero-dependency default while Real Mode is validated against the reachable Docker `29.1.3` daemon.
2. **GitHub rate limits / offline demos:** Mitigated by supporting a local bare/working Git config repo in Real Mode as well as GitHub HTTPS remotes.
3. **Config repo vs app repo confusion:** Mitigated by placing the sample GitOps config repo in `examples/sample-config-repo/` (or an external configured path) strictly separated from GitSync's own `.git`.
4. **Isometric SVG polish effort:** Mitigated by designing a modular set of 5 reusable isometric SVG node components directly derived from the OS Visualized color tokens.

## Pending Work
- Await user review of Phase 0 documentation before beginning Phase 1.

# GitSync — Interactive GitOps Control Center

> **One Repository. One Source of Truth. Automated Deployments.**

GitSync is a Project-Based Learning (PBL) interactive GitOps platform that demonstrates how a Git repository drives application and infrastructure deployments through continuous reconciliation, drift detection, and self-healing.

## Operating Modes
- **Simulation Mode (Default):** Full deterministic GitOps lifecycle (commit → detect → diff → reconcile → deploy → drift → self-heal → fail → rollback) with zero credentials or Docker required. Explicitly labeled `SIMULATED`.
- **Real Deployment Mode:** Monitors a configured Git/GitHub configuration repository, validates YAML & Docker Compose manifests, applies safe deployments via Docker Compose, inspects live containers, and detects real runtime drift.

## Status
**Phase 0 (Discovery, Analysis & Project Setup) — Complete.**  
No application code has been written yet. Review `.planning/` and `docs/` before starting Phase 1.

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

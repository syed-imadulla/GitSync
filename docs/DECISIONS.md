# GitSync — Architecture & Technology Decisions (ADR Log)

## ADR-001: Frontend Stack — React + TypeScript + Vite + Tailwind CSS + Framer Motion + Lucide
- **Decision:** Use the preferred React/TS/Vite/Tailwind stack with Framer Motion for state-driven transitions and Lucide React for icons.
- **Why:** Fast dev server, strict typing, clean CSS-variable token theming, smooth restrained motion that respects `prefers-reduced-motion`.
- **Trade-off:** Slightly larger bundle than vanilla JS, easily justified for an interactive multi-panel control center.

## ADR-002: Architecture Diagram — Custom Isometric SVG (No Heavy Graph Library)
- **Decision:** Handcraft the 5-node isometric architecture diagram as inline SVG + Framer Motion.
- **Why:** GitSync has exactly 5 fixed architectural nodes with a bespoke warm cream/terracotta isometric look (matching OS Visualized). React Flow / D3 would fight the handcrafted isometric aesthetic and add unnecessary dependencies and complexity.
- **Trade-off:** Manual coordinate layout; negligible cost for 5 stable nodes.

## ADR-003: Backend Stack — Node.js + Express + TypeScript
- **Decision:** Use Node.js (`v24.22.1`) + Express + TypeScript in `backend/`.
- **Why:** Same language and types as frontend, minimal boilerplate, built-in `child_process.execFile` and `fs` support, easy SSE streaming.
- **Trade-off:** None significant for a single-operator GitOps control center.

## ADR-004: Real-Time Updates — Server-Sent Events (SSE) with Full Snapshots
- **Decision:** Use `GET /api/events` (SSE) broadcasting full `SystemSnapshot` payloads on state transitions, plus standard REST `POST` endpoints for commands.
- **Why:** Updates are server→client; SSE works over plain HTTP with native browser reconnection and zero extra dependencies (unlike Socket.IO/WebSockets). Full snapshots (< 30KB bounded) eliminate delta-drift bugs between panels.
- **Trade-off:** Slightly more bytes per event than JSON patches, irrelevant at local demo rates.

## ADR-005: Persistence — Atomic JSON File (`backend/data/state.json`)
- **Decision:** Persist bounded state/history (`50` commits, `100` deployments, `500` events) to a local JSON file written atomically (write temp file → rename).
- **Why:** Zero native addon dependencies (avoids `node-gyp` issues on Node 24), human-readable for PBL debugging/inspection, instant startup.
- **Trade-off:** Not suitable for high-concurrency multi-user writes; upgrade path to SQLite (`node:sqlite` or `better-sqlite3`) is noted if requirements ever outgrow single-user scope.

## ADR-006: Safe Git & Docker Execution — `execFile` + Validation Gate
- **Decision:** Invoke Git and Docker Compose strictly via `child_process.execFile` with fixed argument arrays (`shell: false`), allow-listed repo paths, safe YAML parsing, and mandatory `docker compose config` check before `up -d`.
- **Why:** Eliminates shell injection and path traversal while keeping Real Mode genuinely powered by the local `git` (`2.53.0`) and `docker compose` (`v2.40.3`) binaries.
- **Trade-off:** Requires `git` and `docker` CLI on host for Real Mode (Simulation Mode needs neither).

## ADR-007: Strict Separation of Config Repo and App Source Repo
- **Decision:** Place the demo GitOps config repository under `examples/sample-config-repo/` (or configure an external path via `GITSYNC_REPO_PATH`), separate from GitSync's own `.git`.
- **Why:** Demonstrates the core GitOps principle cleanly and prevents GitSync from accidentally mutating or deploying its own control-plane repo.
- **Trade-off:** One small extra directory to initialize in Phase 4.

## ADR-008: Explicit Mode Separation (No Silent Fallback)
- **Decision:** Simulation Mode (`simulation`) is the default so anyone can demo immediately. Switching to Real Mode (`real`) uses real Git/Docker and surfaces real errors clearly if unavailable—never silently falling back to simulation.
- **Why:** Honesty in demos and debugging; users must always know whether an operation actually changed a real container or a simulated state.
- **Trade-off:** Real Mode requires local repo + Docker daemon setup (already verified present on this machine).

# GitSync — Requirements

## 1. Functional Requirements (FR)

### Top Navigation & Mode Control
- **FR-01:** Display GitSync brand identity, active operating mode (`SIMULATION` or `REAL`), GitHub connection status, configured repository name, and branch.
- **FR-02:** Provide an auto-sync toggle (on/off) and a manual `Sync Now` trigger that invokes reconciliation via the backend.
- **FR-03:** Provide a Settings & System Status drawer showing runtime health (Git connectivity, Docker daemon reachability, poll interval, config repo path) without exposing secrets.

### Left System Explorer
- **FR-04:** Provide contextual access to real resources: Repository overview, Configuration files, Application services, Infrastructure services, Deployment environments, Deployment history, and Activity logs.
- **FR-05:** Selecting any resource updates the Right Live Inspector or contextual drawer without navigating away from the primary dashboard.

### Central Interactive GitOps Architecture
- **FR-06:** Render 5 interactive nodes: `Git Repository`, `GitOps Controller`, `Reconciliation Engine`, `Deployment Engine`, and `Docker Runtime Environment`.
- **FR-07:** Clicking a node selects it and displays its live state in the Right Live Inspector.
- **FR-08:** Animate connectors and node states strictly from live backend state: commit detection, controller polling, desired-vs-actual comparison, reconciliation progress, deployment success/failure, drift detection, and self-healing.

### Right Live System Inspector
- **FR-09:** Display component-specific Desired State (from Git), Actual State (from Docker or clearly labeled simulator state), sync status badge, current version, Git commit info, container status, deployment status, last reconciliation time, and errors/warnings.
- **FR-10:** Show a clear field-level diff highlighting where Desired State and Actual State diverge.

### Bottom Deployment Simulator & Controls
- **FR-11:** Support changing application version, editing allowed deployment config fields, and creating a simulated Git commit (Simulation Mode).
- **FR-12:** Support triggering manual reconciliation, introducing configuration drift, running self-healing, toggling/testing a failed deployment, and rolling back to a previous version/commit.
- **FR-13:** Every action follows a deterministic GitOps state machine and produces visible feedback across architecture, inspector, and timeline.

### Activity Timeline & Logs
- **FR-14:** Record every meaningful event: config modified, commit created, change detected, reconciliation started, deployment started, deployment succeeded/failed, drift detected, self-healing completed, rollback performed.
- **FR-15:** Automatically stream new events to the UI in real time and persist deployment/activity history locally.

### Backend GitOps Engine (Simulation & Real Modes)
- **FR-16 (Simulation):** Complete zero-dependency GitOps loop with deterministic transitions, simulated commit history, drift injection, failure injection, self-healing, and rollback. Clearly labeled `SIMULATED` everywhere.
- **FR-17 (Real Git):** Pull/fetch a configured Git/GitHub repository, list recent commits and branches, read allowed YAML/Compose files, parse and validate YAML, and update Desired State on commit change.
- **FR-18 (Real Docker):** Validate Compose config before applying, run scoped `docker compose` operations on the configured sample stack only, inspect container status/health/ports/images, and detect real runtime drift.
- **FR-19 (Reconciliation Loop):** Periodically compare Desired vs Actual state when auto-sync is enabled, skip no-op deployments, surface failures cleanly, and recover drifted services.

## 2. Non-Functional Requirements (NFR)
- **NFR-01 (Single Source of Truth):** Frontend never holds independent simulation logic; all state transitions originate in the backend and stream via SSE (`GET /api/events`).
- **NFR-02 (Security):** No tokens/secrets in frontend bundles or logs; no arbitrary shell execution; path traversal protection on config files; Compose validation gate before deploy; browser never touches Docker socket.
- **NFR-03 (Performance):** Initial dashboard load under 2s locally; SSE updates reflected in UI within 200ms of backend transition; bounded in-memory/persisted event history (e.g., latest 500 events) to prevent unbounded growth.
- **NFR-04 (Visual Fidelity):** Follow the warm-dark charcoal + terracotta + cream isometric aesthetic from the OS Visualized reference screenshots; zero purple/blue gradients or neon effects.
- **NFR-05 (Accessibility):** Keyboard-focusable nodes and controls, sufficient text contrast on dark panels (`#F2ECE6` on `#1A1816`/`#24201E`), clear text + icon status indicators (never color alone), `prefers-reduced-motion` support.
- **NFR-06 (Simplicity & Maintainability):** Minimal dependencies, clear separation of frontend/backend/sample-config-repo, TypeScript strictness, and focused unit/integration tests for state machine, diffing, YAML validation, and API routes.

## 3. Acceptance Criteria (Project-Level)
- Simulation Mode executes the full commit → detect → diff → reconcile → deploy → drift → self-heal → fail → rollback loop deterministically with zero external credentials.
- Real Mode detects a real commit in a configured Git repo and updates a real Docker Compose service (or cleanly reports why Docker/Git is unconfigured/unreachable).
- All dashboard views always agree on the current commit SHA, desired version, actual version, sync status, and latest event.
- Automated tests pass for state transitions, diff engine, YAML safety validator, and core API endpoints.
- Security review confirms zero exposed secrets and zero arbitrary command execution paths.

## 4. MVP Boundaries
- **In Scope:** Single active environment stack (default `production` with optional `staging` profile in config), one configured config repository at a time, local JSON/SQLite-free or lightweight persistence (decided in `docs/DECISIONS.md`), SSE real-time updates, custom isometric SVG architecture diagram.
- **Out of Scope:** Multi-repo management, RBAC/login system, Helm/Kubernetes clusters, webhook public tunneling, cloud deployments, embedded web terminal.

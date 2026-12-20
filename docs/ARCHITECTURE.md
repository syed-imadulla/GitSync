# GitSync — System Architecture

## 1. High-Level Architecture

```mermaid
flowchart LR
  subgraph UI["Frontend (React + TypeScript + Vite)"]
    TopBar["Top Navigation"]
    Explorer["System Explorer"]
    ArchViz["Interactive Isometric Architecture (SVG)"]
    Inspector["Live System Inspector"]
    Simulator["Bottom Deployment Simulator"]
    Timeline["Activity Timeline & Logs"]
  end

  subgraph API["Backend (Node.js + Express + TypeScript)"]
    Routes["REST API (/api/*)"]
    SSE["SSE Event Stream (/api/events)"]
    Store["GitSyncStore (Single State Source)"]
    FSM["GitOps State Machine"]
    Reconciler["Reconciliation Engine"]
    SimAdapter["Simulation Adapter"]
    GitAdapter["Git / GitHub Service"]
    DockerAdapter["Docker Compose Service"]
    Persist["Atomic JSON Persistence"]
  end

  subgraph Ext["External Systems (Real Mode Only)"]
    GitRepo["Configured Git Config Repo"]
    Docker["Docker Engine & Compose Runtime"]
  end

  UI -- "POST /api/* commands" --> Routes
  SSE -- "Full snapshots + incremental events" --> UI
  Routes --> FSM
  FSM --> Store
  Reconciler --> FSM
  Store --> SSE
  Store --> Persist
  FSM -- "mode = simulation" --> SimAdapter
  FSM -- "mode = real" --> GitAdapter
  FSM -- "mode = real" --> DockerAdapter
  GitAdapter <--> GitRepo
  DockerAdapter <--> Docker
```

## 2. Core Architectural Principle: One Shared State

Every UI surface reads from **one** client store hydrated by `GET /api/state` and kept live by `GET /api/events` (Server-Sent Events). There are **no** independent simulations inside UI components.

The backend separates five distinct state slices:
1. **Desired State** — Parsed from Git configuration (`gitsync.yaml` + `docker-compose.yml`). Never silently overridden by backend runtime state.
2. **Actual State** — Observed from Docker Compose container inspection (Real Mode) or explicitly tagged simulator state (Simulation Mode).
3. **Controller State** — Current FSM phase, active operation, selected mode (`simulation` | `real`), auto-sync flag, poll interval, and last error.
4. **Deployment State** — Active/last deployment record, version, commit SHA, duration, outcome, rollback target, and simulated failure flag.
5. **Activity State** — Bounded chronological event log (latest 500 events) emitted for every state transition.

## 3. GitOps Lifecycle State Machine

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> detecting: Commit / Poll / Manual Sync
  detecting --> diffing: Desired state parsed
  detecting --> failed: Invalid YAML / Git error
  diffing --> synced: No diff (no-op guard)
  diffing --> drifted: Runtime diverges from Git
  diffing --> reconciling: Desired != Actual
  drifted --> healing: Self-heal triggered / Auto-sync on
  healing --> deploying
  reconciling --> deploying: Apply plan valid
  deploying --> synced: Deploy succeeded & healthy
  deploying --> failed: Deploy error / injected failure
  failed --> rolling_back: Rollback triggered
  rolling_back --> synced: Previous version restored
  synced --> detecting: New commit / Poll
  synced --> drifted: Drift injected / Container stopped
```

## 4. Dual Operating Modes

| Concern | Simulation Mode (Default) | Real Deployment Mode |
|---------|---------------------------|----------------------|
| Credentials required | None | Optional `GITHUB_TOKEN` (only for private HTTPS repos) |
| Docker required | None | Yes (local Docker Engine + Compose v2) |
| Source of Desired State | Deterministic in-memory Git repo model | Configured local/remote Git config repo (`examples/sample-config-repo/` or `GITSYNC_REPO_PATH`) |
| Source of Actual State | Deterministic simulator runtime (`source: "simulated"`) | `docker compose ps --format json` (`source: "docker"`) |
| Labels in UI | Explicitly badged `SIMULATED` | Explicitly badged `REAL` |
| Failure behavior | Controlled failure injection for demos | Real stderr/error details surfaced; never silently falls back to simulation |

## 5. Planned Directory Layout

```text
devops/
├── frontend/
│   └── src/
│       ├── components/         # Shared UI primitives (Panel, Badge, Button, Drawer)
│       ├── features/
│       │   ├── topbar/         # Brand, mode badge, repo/branch, sync controls
│       │   ├── explorer/       # Left resource explorer rail
│       │   ├── architecture/   # 5-node isometric SVG + animated connectors
│       │   ├── inspector/      # Right Desired vs Actual live inspector
│       │   ├── simulator/      # Bottom deterministic control strip
│       │   └── activity/       # Event timeline & logs drawer/panel
│       ├── hooks/              # useGitSyncStream (SSE + reconnect)
│       ├── services/           # Typed API client
│       ├── store/              # Single React state provider synced to SSE
│       ├── types/              # Shared API & state types
│       └── styles/             # Design tokens (CSS custom properties)
├── backend/
│   └── src/
│       ├── routes/             # Express REST + SSE routes
│       ├── services/
│       │   ├── state/          # GitSyncStore, FSM, diff engine
│       │   ├── simulator/      # Deterministic simulation adapter
│       │   ├── git/            # Safe Git reader & YAML validator
│       │   ├── docker/         # Safe Docker Compose runner & inspector
│       │   └── reconciler/     # Polling loop & no-op guard
│       ├── persistence/        # Atomic JSON state store
│       └── types/              # Canonical TypeScript interfaces
├── examples/
│   ├── sample-config-repo/     # Separate GitOps config repo (source of truth)
│   └── sample-app/             # Minimal versioned HTTP service for real deploys
├── docs/                       # Architecture, UI, API, Data, Security, Test, Skills, Decisions
└── .planning/                  # PROJECT, REQUIREMENTS, ROADMAP, STATE, config.json
```

## 6. Key Design Safeguards
- **Single-flight reconciliation:** Only one reconcile/deploy transition runs at a time; concurrent triggers queue or return `409 Conflict` with clear feedback.
- **No-op guard:** If normalized Desired State === Actual State (same version, replicas, env/config hash, healthy containers), reconciliation records a `no_change` check and skips `docker compose up`.
- **Config/Source separation:** GitSync monitors an external or `examples/sample-config-repo/` Git repository, never treating its own application repository root as the deployment source of truth.

# GitSync — Data Model

All frontend and backend types mirror these canonical structures. Keep one shared definition in mind so Phase 1/3 types stay identical across the wire.

## 1. Enums & Scalar Types

```ts
export type OperatingMode = "simulation" | "real";

export type DataSource = "simulated" | "git" | "docker";

export type ControllerPhase =
  | "idle"
  | "detecting"
  | "diffing"
  | "reconciling"
  | "deploying"
  | "synced"
  | "drifted"
  | "healing"
  | "rolling_back"
  | "failed";

export type SyncStatus = "synced" | "out_of_sync" | "drifted" | "syncing" | "failed" | "unknown";

export type NodeId = "git-repo" | "controller" | "reconciler" | "deployer" | "docker-runtime";

export type EventCategory = "git" | "reconcile" | "deploy" | "drift" | "heal" | "rollback" | "system" | "error";

export type EventSeverity = "info" | "success" | "warning" | "error";
```

## 2. Desired State (Source of Truth: Git)

```ts
export interface ServiceConfig {
  name: string;
  image: string;
  version: string;
  replicas: number;
  port: number;
  env: Record<string, string>;
  role: "app" | "infra";
}

export interface GitCommitInfo {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  timestamp: string;
  source: "simulated" | "git";
}

export interface DesiredState {
  source: "simulated" | "git";
  repository: string;
  branch: string;
  environment: string;
  commit: GitCommitInfo;
  appVersion: string;
  configHash: string;
  services: ServiceConfig[];
  rawConfigFiles: Array<{ path: string; content: string }>;
}
```

## 3. Actual State (Source: Docker or Explicitly Labeled Simulator)

```ts
export interface ObservedService {
  name: string;
  image: string;
  version: string;
  replicas: number;
  port: number;
  containerStatus: "running" | "stopped" | "restarting" | "missing" | "failed";
  health: "healthy" | "unhealthy" | "starting" | "unknown";
  env: Record<string, string>;
  role: "app" | "infra";
}

export interface ActualState {
  source: "simulated" | "docker";
  observedAt: string;
  appVersion: string;
  configHash: string;
  services: ObservedService[];
  dockerAvailable: boolean;
  driftDetected: boolean;
  driftReasons: string[];
}
```

## 4. Diff Representation

```ts
export interface StateDiffItem {
  service: string;
  field: string;
  desired: string;
  actual: string;
  kind: "added" | "removed" | "modified";
}
```

## 5. Controller & Deployment State

```ts
export interface ControllerState {
  mode: OperatingMode;
  phase: ControllerPhase;
  syncStatus: SyncStatus;
  autoSync: boolean;
  pollIntervalMs: number;
  simulateNextFailure: boolean;
  isBusy: boolean;
  lastCheckedAt: string | null;
  lastReconciledAt: string | null;
  activeMessage: string;
  lastError: string | null;
}

export interface DeploymentRecord {
  id: string;
  timestamp: string;
  mode: OperatingMode;
  trigger: "manual" | "auto" | "commit" | "heal" | "rollback" | "drift_test";
  commitSha: string;
  fromVersion: string;
  toVersion: string;
  status: "succeeded" | "failed" | "rolled_back" | "skipped";
  durationMs: number;
  summary: string;
  error?: string;
}
```

## 6. Activity Event

```ts
export interface ActivityEvent {
  id: string;
  timestamp: string;
  mode: OperatingMode;
  category: EventCategory;
  severity: EventSeverity;
  nodeId?: NodeId;
  message: string;
  details?: Record<string, string | number | boolean>;
}
```

## 7. Complete State Snapshot (`GET /api/state` & SSE `snapshot`)

```ts
export interface SystemSnapshot {
  revision: number;
  desired: DesiredState;
  actual: ActualState;
  diff: StateDiffItem[];
  controller: ControllerState;
  commits: GitCommitInfo[];
  deployments: DeploymentRecord[];
  activity: ActivityEvent[];
  system: {
    gitConnected: boolean;
    dockerConnected: boolean;
    repoConfigured: boolean;
    repoPathLabel: string;
  };
}
```

## 8. Persistence Bounds
- `commits`: capped at latest `50` entries.
- `deployments`: capped at latest `100` entries.
- `activity`: capped at latest `500` entries.
- Stored atomically in `backend/data/state.json` (gitignored).

export type OperatingMode = "simulation" | "real";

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

export type EventCategory =
  | "git"
  | "reconcile"
  | "deploy"
  | "drift"
  | "heal"
  | "rollback"
  | "system"
  | "error";

export type EventSeverity = "info" | "success" | "warning" | "error";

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

export interface ConfigFilePreview {
  path: string;
  content: string;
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
  rawConfigFiles: ConfigFilePreview[];
}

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

export interface StateDiffItem {
  service: string;
  field: string;
  desired: string;
  actual: string;
  kind: "added" | "removed" | "modified";
}

export interface ControllerState {
  mode: OperatingMode;
  phase: ControllerPhase;
  syncStatus: SyncStatus;
  autoSync: boolean;
  pollIntervalMs: number;
  runtimeMonitorIntervalMs: number;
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

export interface GitSourceStatus {
  configured: boolean;
  connected: boolean;
  sourceType: "none" | "local" | "github";
  repository: string | null;
  branch: string | null;
  latestSha: string | null;
  pinnedCommitSha: string | null;
  lastCheckedAt: string | null;
  lastUpdatedAt: string | null;
  hasUncommittedChanges: boolean;
  authConfigured: boolean;
  error: string | null;
}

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
    gitStatus: GitSourceStatus;
  };
}

/** Internal persisted record pairing the public snapshot with commit configs for exact rollback. */
export interface PersistedState {
  snapshot: SystemSnapshot;
  commitConfigs: Record<string, DesiredState>;
}

export const LIMITS = {
  maxCommits: 50,
  maxDeployments: 100,
  maxActivity: 500,
  minPollIntervalMs: 3000,
  maxPollIntervalMs: 60000,
  minRuntimeMonitorMs: 5000,
  maxRuntimeMonitorMs: 60000,
} as const;

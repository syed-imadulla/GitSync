import type { SystemSnapshot } from "../types/dashboard";

const GITSYNC_YAML = `apiVersion: gitsync/v1
environment: production
repository: sample-config-repo
branch: main
autoSync: true
pollIntervalMs: 10000
services:
  web-app:
    image: gitsync/sample-app
    version: "1.2.0"
    replicas: 2
    port: 8080
    role: app
  redis:
    image: redis
    version: "7.2-alpine"
    replicas: 1
    port: 6379
    role: infra
`;

const COMPOSE_YAML = `services:
  web-app:
    image: gitsync/sample-app:1.2.0
    ports:
      - "8080:8080"
    deploy:
      replicas: 2
    environment:
      APP_VERSION: "1.2.0"
      NODE_ENV: "production"
  redis:
    image: redis:7.2-alpine
    ports:
      - "6379:6379"
`;

/**
 * Single static preview snapshot shared by every Phase 2 dashboard panel.
 * Replaced by GET /api/state + SSE (/api/events) in Phase 3.
 */
export const PREVIEW_SNAPSHOT: SystemSnapshot = {
  revision: 1,
  isPreview: true,
  desired: {
    source: "simulated",
    repository: "sample-config-repo",
    branch: "main",
    environment: "production",
    commit: {
      sha: "a4f8c21d9e0b7741a3f2d6c8b1e49f0021c8e7a1",
      shortSha: "a4f8c21",
      message: "chore(release): bump web-app to 1.2.0 and scale to 2 replicas",
      author: "operator@gitsync.local",
      timestamp: "2026-12-20T10:30:00Z",
      source: "simulated",
    },
    appVersion: "1.2.0",
    configHash: "sha256:9f2a8c4e",
    services: [
      {
        name: "web-app",
        image: "gitsync/sample-app:1.2.0",
        version: "1.2.0",
        replicas: 2,
        port: 8080,
        env: { APP_VERSION: "1.2.0", NODE_ENV: "production" },
        role: "app",
      },
      {
        name: "redis",
        image: "redis:7.2-alpine",
        version: "7.2-alpine",
        replicas: 1,
        port: 6379,
        env: { APPENDONLY: "yes" },
        role: "infra",
      },
    ],
    rawConfigFiles: [
      { path: "gitsync.yaml", content: GITSYNC_YAML },
      { path: "docker-compose.yml", content: COMPOSE_YAML },
    ],
  },
  actual: {
    source: "simulated",
    observedAt: "2026-12-20T10:30:12Z",
    appVersion: "1.1.0",
    configHash: "sha256:4d11b70a",
    services: [
      {
        name: "web-app",
        image: "gitsync/sample-app:1.1.0",
        version: "1.1.0",
        replicas: 1,
        port: 8080,
        containerStatus: "running",
        health: "healthy",
        env: { APP_VERSION: "1.1.0", NODE_ENV: "production" },
        role: "app",
      },
      {
        name: "redis",
        image: "redis:7.2-alpine",
        version: "7.2-alpine",
        replicas: 1,
        port: 6379,
        containerStatus: "running",
        health: "healthy",
        env: { APPENDONLY: "yes" },
        role: "infra",
      },
    ],
    dockerAvailable: false,
    driftDetected: false,
    driftReasons: [],
  },
  diff: [
    {
      service: "web-app",
      field: "version",
      desired: "1.2.0",
      actual: "1.1.0",
      kind: "modified",
    },
    {
      service: "web-app",
      field: "replicas",
      desired: "2",
      actual: "1",
      kind: "modified",
    },
  ],
  controller: {
    mode: "simulation",
    phase: "diffing",
    syncStatus: "out_of_sync",
    autoSync: true,
    pollIntervalMs: 10000,
    simulateNextFailure: false,
    isBusy: false,
    lastCheckedAt: "2026-12-20T10:30:12Z",
    lastReconciledAt: "2026-12-20T10:18:40Z",
    activeMessage: "Preview state: desired commit a4f8c21 differs from running v1.1.0 (2 fields).",
    lastError: null,
  },
  commits: [
    {
      sha: "a4f8c21d9e0b7741a3f2d6c8b1e49f0021c8e7a1",
      shortSha: "a4f8c21",
      message: "chore(release): bump web-app to 1.2.0 and scale to 2 replicas",
      author: "operator@gitsync.local",
      timestamp: "2026-12-20T10:30:00Z",
      source: "simulated",
    },
    {
      sha: "7c31d09f4a2e8b12d0f7c11a84e3b9f50c2a1d66",
      shortSha: "7c31d09",
      message: "feat(app): deploy web-app v1.1.0 with health endpoint",
      author: "operator@gitsync.local",
      timestamp: "2026-12-20T10:18:00Z",
      source: "simulated",
    },
    {
      sha: "1b90e44a3c7d55e1a9b2f8c0d4e7a6b31f0c9e22",
      shortSha: "1b90e44",
      message: "init: baseline gitsync.yaml and docker-compose.yml",
      author: "operator@gitsync.local",
      timestamp: "2026-12-20T10:00:00Z",
      source: "simulated",
    },
  ],
  deployments: [
    {
      id: "dep-003",
      timestamp: "2026-12-20T10:18:40Z",
      mode: "simulation",
      trigger: "commit",
      commitSha: "7c31d09",
      fromVersion: "1.0.0",
      toVersion: "1.1.0",
      status: "succeeded",
      durationMs: 1420,
      summary: "Preview deployment record: web-app updated to 1.1.0",
    },
    {
      id: "dep-002",
      timestamp: "2026-12-20T10:09:15Z",
      mode: "simulation",
      trigger: "rollback",
      commitSha: "1b90e44",
      fromVersion: "1.1.0-rc1",
      toVersion: "1.0.0",
      status: "rolled_back",
      durationMs: 980,
      summary: "Preview rollback record: reverted failed candidate 1.1.0-rc1",
      error: "Readiness check timed out on port 8080 (preview example)",
    },
    {
      id: "dep-001",
      timestamp: "2026-12-20T10:01:05Z",
      mode: "simulation",
      trigger: "manual",
      commitSha: "1b90e44",
      fromVersion: "0.0.0",
      toVersion: "1.0.0",
      status: "succeeded",
      durationMs: 1680,
      summary: "Preview deployment record: initial baseline stack deployed",
    },
  ],
  activity: [
    {
      id: "evt-06",
      timestamp: "2026-12-20T10:30:12Z",
      mode: "simulation",
      category: "reconcile",
      severity: "warning",
      nodeId: "reconciler",
      message: "Diff detected: web-app version 1.1.0 -> 1.2.0 and replicas 1 -> 2 (preview).",
    },
    {
      id: "evt-05",
      timestamp: "2026-12-20T10:30:04Z",
      mode: "simulation",
      category: "git",
      severity: "info",
      nodeId: "git-repo",
      message: "Commit a4f8c21 staged in preview repository sample-config-repo (main).",
    },
    {
      id: "evt-04",
      timestamp: "2026-12-20T10:18:40Z",
      mode: "simulation",
      category: "deploy",
      severity: "success",
      nodeId: "docker-runtime",
      message: "Deployment dep-003 completed: web-app running v1.1.0 (preview).",
    },
    {
      id: "evt-03",
      timestamp: "2026-12-20T10:14:22Z",
      mode: "simulation",
      category: "drift",
      severity: "warning",
      nodeId: "docker-runtime",
      message: "Runtime drift example recorded: container replicas deviated from Git state.",
    },
    {
      id: "evt-02",
      timestamp: "2026-12-20T10:09:15Z",
      mode: "simulation",
      category: "error",
      severity: "error",
      nodeId: "deployer",
      message: "Preview failed deploy example: readiness probe timed out on 1.1.0-rc1.",
    },
    {
      id: "evt-01",
      timestamp: "2026-12-20T10:01:05Z",
      mode: "simulation",
      category: "system",
      severity: "info",
      nodeId: "controller",
      message: "GitSync UI preview snapshot initialized (Phase 2 read-only fixture).",
    },
  ],
  system: {
    gitConnected: false,
    dockerConnected: false,
    repoConfigured: false,
    repoPathLabel: "examples/sample-config-repo (preview fixture)",
  },
};

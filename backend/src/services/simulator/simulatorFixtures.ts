import { createHash } from "node:crypto";
import type {
  ConfigFilePreview,
  DesiredState,
  PersistedState,
  ServiceConfig,
} from "../../types/domain.js";
import { computeConfigHash } from "../state/diffEngine.js";

export function makeSimulatedSha(seed: string): string {
  return createHash("sha1").update(seed).digest("hex");
}

export function buildConfigFiles(services: readonly ServiceConfig[], branch: string, pollIntervalMs: number): ConfigFilePreview[] {
  const app = services.find((s) => s.role === "app");
  const redis = services.find((s) => s.name === "redis");

  const gitsyncYaml = [
    "apiVersion: gitsync/v1",
    "environment: production",
    "repository: sample-config-repo",
    `branch: ${branch}`,
    `pollIntervalMs: ${pollIntervalMs}`,
    "services:",
    ...services.flatMap((s) => [
      `  ${s.name}:`,
      `    image: ${s.image.split(":")[0] ?? s.image}`,
      `    version: "${s.version}"`,
      `    replicas: ${s.replicas}`,
      `    port: ${s.port}`,
      `    role: ${s.role}`,
    ]),
  ].join("\n") + "\n";

  const composeLines = [
    "services:",
    ...(app
      ? [
          "  web-app:",
          `    image: gitsync/sample-app:${app.version}`,
          "    ports:",
          `      - "${app.port}:${app.port}"`,
          "    deploy:",
          `      replicas: ${app.replicas}`,
          "    environment:",
          ...Object.entries(app.env).map(([k, v]) => `      ${k}: "${v}"`),
        ]
      : []),
    ...(redis
      ? [
          "  redis:",
          `    image: redis:${redis.version}`,
          "    ports:",
          `      - "${redis.port}:${redis.port}"`,
        ]
      : []),
  ].join("\n") + "\n";

  return [
    { path: "gitsync.yaml", content: gitsyncYaml },
    { path: "docker-compose.yml", content: composeLines },
  ];
}

export function createBaselineState(nowIso = new Date().toISOString()): PersistedState {
  const services: ServiceConfig[] = [
    {
      name: "web-app",
      image: "gitsync/sample-app:1.0.0",
      version: "1.0.0",
      replicas: 1,
      port: 8080,
      env: { APP_VERSION: "1.0.0", NODE_ENV: "production" },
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
  ];

  const sha = makeSimulatedSha("gitsync-baseline-v1.0.0");
  const shortSha = sha.slice(0, 7);
  const configHash = computeConfigHash(services);

  const commit = {
    sha,
    shortSha,
    message: "init: baseline web-app v1.0.0 configuration",
    author: "simulator@gitsync.local",
    timestamp: nowIso,
    source: "simulated" as const,
  };

  const desired: DesiredState = {
    source: "simulated",
    repository: "sample-config-repo",
    branch: "main",
    environment: "production",
    commit,
    appVersion: "1.0.0",
    configHash,
    services,
    rawConfigFiles: buildConfigFiles(services, "main", 10000),
  };

  return {
    snapshot: {
      revision: 1,
      desired,
      actual: {
        source: "simulated",
        observedAt: nowIso,
        appVersion: "1.0.0",
        configHash,
        services: services.map((s) => ({
          ...s,
          env: { ...s.env },
          containerStatus: "running",
          health: "healthy",
        })),
        dockerAvailable: false,
        driftDetected: false,
        driftReasons: [],
      },
      diff: [],
      controller: {
        mode: "simulation",
        phase: "synced",
        syncStatus: "synced",
        autoSync: false,
        pollIntervalMs: 10000,
        runtimeMonitorIntervalMs: 8000,
        simulateNextFailure: false,
        isBusy: false,
        lastCheckedAt: nowIso,
        lastReconciledAt: nowIso,
        activeMessage: "Everything is running smoothly.",
        lastError: null,
      },
      commits: [commit],
      deployments: [
        {
          id: "dep-baseline",
          timestamp: nowIso,
          mode: "simulation",
          trigger: "manual",
          commitSha: shortSha,
          fromVersion: "0.0.0",
          toVersion: "1.0.0",
          status: "succeeded",
          durationMs: 0,
          summary: "Baseline simulated stack initialized at v1.0.0.",
        },
      ],
      activity: [
        {
          id: "evt-baseline",
          timestamp: nowIso,
          mode: "simulation",
          category: "system",
          severity: "success",
          nodeId: "controller",
          message: "Simulation started clean at v1.0.0. Everything is running smoothly.",
        },
      ],
      system: {
        gitConnected: false,
        dockerConnected: false,
        repoConfigured: false,
        repoPathLabel: "simulated://sample-config-repo",
        gitStatus: {
          configured: false,
          connected: false,
          sourceType: "none",
          repository: null,
          branch: null,
          latestSha: null,
          pinnedCommitSha: null,
          lastCheckedAt: null,
          lastUpdatedAt: null,
          hasUncommittedChanges: false,
          authConfigured: false,
          error: null,
        },
      },
    },
    commitConfigs: {
      [sha]: structuredClone(desired),
    },
  };
}

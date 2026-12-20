import path from "node:path";
import express, { type Express } from "express";
import { resolveAppRootDir } from "./config/paths.js";
import { apiNotFoundHandler, errorHandler } from "./middleware/errorHandler.js";
import { createApiRouter } from "./routes/api.js";
import { DockerService } from "./services/docker/dockerService.js";
import { RealReconciler } from "./services/docker/realReconciler.js";
import { EventPublisher } from "./services/events/eventPublisher.js";
import { GitService } from "./services/git/gitService.js";
import { JsonStateRepository } from "./services/persistence/jsonStateRepository.js";
import { SimulatorService } from "./services/simulator/simulatorService.js";
import { GitSyncStore } from "./services/state/GitSyncStore.js";

export interface AppOptions {
  stateFilePath?: string | null;
  stepDelayMs?: number;
  heartbeatMs?: number;
  enablePolling?: boolean;
  appRootDir?: string;
  gitRepoPath?: string;
  gitRepoUrl?: string;
  gitBranch?: string;
  githubToken?: string;
}

export interface AppContext {
  app: Express;
  store: GitSyncStore;
  simulator: SimulatorService;
  gitService: GitService;
  dockerService: DockerService;
  realReconciler: RealReconciler;
  publisher: EventPublisher;
  dispose: () => void;
}

export function createAppContext(options?: AppOptions): AppContext {
  const appRootDir = resolveAppRootDir(options?.appRootDir);
  const repo =
    options?.stateFilePath === null
      ? null
      : new JsonStateRepository(
          options?.stateFilePath ?? path.resolve(appRootDir, "backend/data/state.json")
        );

  const store = new GitSyncStore(repo);
  const publisher = new EventPublisher(options?.heartbeatMs ?? 15000);
  const simulator = new SimulatorService(store, { stepDelayMs: options?.stepDelayMs ?? 300 });
  const dockerService = new DockerService({ appRootDir });
  const gitService = new GitService(store, simulator, {
    appRootDir,
    repoPath: options?.gitRepoPath ?? process.env.GITSYNC_REPO_PATH,
    repoUrl: options?.gitRepoUrl ?? process.env.GITSYNC_REPO_URL,
    branch: options?.gitBranch ?? process.env.GITSYNC_REPO_BRANCH,
    githubToken: options?.githubToken ?? process.env.GITHUB_TOKEN,
  });
  const realReconciler = new RealReconciler(store, dockerService, gitService);

  const unsubscribe = store.subscribe((snapshot) => {
    publisher.broadcastSnapshot(snapshot);
  });

  if (options?.enablePolling !== false) {
    simulator.startPolling();
    gitService.startPolling();
    realReconciler.startMonitoring();
  }

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.use("/api", createApiRouter(store, simulator, publisher, gitService, realReconciler));
  app.use("/api", apiNotFoundHandler);
  app.use(errorHandler);

  return {
    app,
    store,
    simulator,
    gitService,
    dockerService,
    realReconciler,
    publisher,
    dispose: () => {
      unsubscribe();
      simulator.stopPolling();
      gitService.stopPolling();
      realReconciler.stopMonitoring();
      publisher.closeAll();
    },
  };
}

export function createApp(options?: AppOptions): Express {
  return createAppContext(options).app;
}

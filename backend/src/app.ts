import path from "node:path";
import express, { type Express } from "express";
import { apiNotFoundHandler, errorHandler } from "./middleware/errorHandler.js";
import { createApiRouter } from "./routes/api.js";
import { EventPublisher } from "./services/events/eventPublisher.js";
import { JsonStateRepository } from "./services/persistence/jsonStateRepository.js";
import { SimulatorService } from "./services/simulator/simulatorService.js";
import { GitSyncStore } from "./services/state/GitSyncStore.js";

export interface AppOptions {
  stateFilePath?: string | null;
  stepDelayMs?: number;
  heartbeatMs?: number;
  enablePolling?: boolean;
}

export interface AppContext {
  app: Express;
  store: GitSyncStore;
  simulator: SimulatorService;
  publisher: EventPublisher;
  dispose: () => void;
}

export function createAppContext(options?: AppOptions): AppContext {
  const repo =
    options?.stateFilePath === null
      ? null
      : new JsonStateRepository(
          options?.stateFilePath ?? path.resolve(process.cwd(), "data/state.json")
        );

  const store = new GitSyncStore(repo);
  const publisher = new EventPublisher(options?.heartbeatMs ?? 15000);
  const simulator = new SimulatorService(store, { stepDelayMs: options?.stepDelayMs ?? 300 });

  const unsubscribe = store.subscribe((snapshot) => {
    publisher.broadcastSnapshot(snapshot);
  });

  if (options?.enablePolling !== false) {
    simulator.startPolling();
  }

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.use("/api", createApiRouter(store, simulator, publisher));
  app.use("/api", apiNotFoundHandler);
  app.use(errorHandler);

  return {
    app,
    store,
    simulator,
    publisher,
    dispose: () => {
      unsubscribe();
      simulator.stopPolling();
      publisher.closeAll();
    },
  };
}

export function createApp(options?: AppOptions): Express {
  return createAppContext(options).app;
}

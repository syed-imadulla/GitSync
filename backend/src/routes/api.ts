import { Router, type Response } from "express";
import { RealModeError, type RealReconciler } from "../services/docker/realReconciler.js";
import type { EventPublisher } from "../services/events/eventPublisher.js";
import type { GitService } from "../services/git/gitService.js";
import {
  ValidationError,
  type SimulatorService,
} from "../services/simulator/simulatorService.js";
import { ConflictError, type GitSyncStore } from "../services/state/GitSyncStore.js";
import type { ApiErrorResponse, HealthResponse } from "../types/api.js";

function sendError(res: Response, err: unknown): void {
  if (err instanceof ValidationError) {
    const body: ApiErrorResponse = { error: err.message, code: "VALIDATION_ERROR" };
    res.status(400).json(body);
    return;
  }
  if (err instanceof ConflictError) {
    const body: ApiErrorResponse = { error: err.message, code: "CONFLICT" };
    res.status(409).json(body);
    return;
  }
  if (err instanceof RealModeError) {
    const body: ApiErrorResponse = { error: err.message, code: "MODE_ERROR" };
    res.status(409).json(body);
    return;
  }
  throw err;
}

export function createApiRouter(
  store: GitSyncStore,
  simulator: SimulatorService,
  publisher: EventPublisher,
  gitService: GitService,
  realReconciler: RealReconciler
): Router {
  const router = Router();

  // Read & stream endpoints
  router.get("/health", (_req, res) => {
    const snap = store.getSnapshot();
    const payload: HealthResponse = {
      status: "ok",
      mode: snap.controller.mode,
      dockerConnected: snap.system.dockerConnected,
      gitConnected: snap.system.gitConnected,
      uptimeSec: Math.floor(process.uptime()),
    };
    res.json(payload);
  });

  router.get("/state", (_req, res) => {
    res.json(store.getSnapshot());
  });

  router.get("/events", (_req, res) => {
    publisher.addClient(res, store.getSnapshot());
  });

  router.get("/commits", (_req, res) => {
    res.json({ commits: store.getSnapshot().commits });
  });

  router.get("/deployments", (_req, res) => {
    res.json({ deployments: store.getSnapshot().deployments });
  });

  router.get("/activity", (req, res) => {
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const all = store.getSnapshot().activity;
    const activity =
      category && category !== "all" ? all.filter((e) => e.category === category) : all;
    res.json({ activity });
  });

  // Git integration endpoints
  router.get("/git/status", (_req, res) => {
    res.json(gitService.getStatus());
  });

  router.post("/git/poll", async (_req, res, next) => {
    try {
      const snap = await gitService.poll();
      res.json(snap);
    } catch (err) {
      if (err instanceof ConflictError || err instanceof ValidationError) {
        sendError(res, err);
        return;
      }
      next(err);
    }
  });

  router.post("/git/unpin", async (_req, res, next) => {
    try {
      const snap = await gitService.unpinAndPoll();
      res.json(snap);
    } catch (err) {
      if (err instanceof ConflictError || err instanceof ValidationError) {
        sendError(res, err);
        return;
      }
      next(err);
    }
  });

  // Docker inspection endpoint (Real Mode only)
  router.post("/docker/inspect", async (_req, res, next) => {
    try {
      const snap = await realReconciler.inspect();
      res.json(snap);
    } catch (err) {
      if (err instanceof RealModeError || err instanceof ConflictError) {
        sendError(res, err);
        return;
      }
      next(err);
    }
  });

  // Control endpoints
  router.post("/mode", async (req, res, next) => {
    try {
      const mode = req.body?.mode;
      if (mode === "simulation") {
        res.json(realReconciler.switchToSimulationMode());
        return;
      }
      if (mode === "real") {
        res.json(await realReconciler.enableRealMode());
        return;
      }
      const body: ApiErrorResponse = {
        error: "Mode must be 'simulation' or 'real'.",
        code: "VALIDATION_ERROR",
      };
      res.status(400).json(body);
    } catch (err) {
      if (err instanceof RealModeError || err instanceof ConflictError) {
        sendError(res, err);
        return;
      }
      next(err);
    }
  });

  router.post("/settings", (req, res) => {
    try {
      const { autoSync, pollIntervalMs, runtimeMonitorIntervalMs, simulateNextFailure } =
        (req.body ?? {}) as Record<string, unknown>;
      const updated = simulator.updateSettings({
        ...(typeof autoSync === "boolean" ? { autoSync } : {}),
        ...(typeof pollIntervalMs === "number" ? { pollIntervalMs } : {}),
        ...(typeof runtimeMonitorIntervalMs === "number" ? { runtimeMonitorIntervalMs } : {}),
        ...(typeof simulateNextFailure === "boolean" ? { simulateNextFailure } : {}),
      });
      if (runtimeMonitorIntervalMs !== undefined && updated.controller.mode === "real") {
        realReconciler.startMonitoring();
      }
      res.json(updated);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post("/heal", async (_req, res, next) => {
    try {
      const mode = store.getSnapshot().controller.mode;
      const snap =
        mode === "real"
          ? await realReconciler.heal("manual")
          : await simulator.heal();
      res.json(snap);
    } catch (err) {
      if (err instanceof ConflictError || err instanceof ValidationError || err instanceof RealModeError) {
        sendError(res, err);
        return;
      }
      next(err);
    }
  });

  router.post("/reconcile", async (_req, res, next) => {
    try {
      const mode = store.getSnapshot().controller.mode;
      const snap =
        mode === "real"
          ? await realReconciler.reconcile("manual")
          : await simulator.reconcile("manual");
      res.json(snap);
    } catch (err) {
      if (err instanceof ConflictError || err instanceof ValidationError || err instanceof RealModeError) {
        sendError(res, err);
        return;
      }
      next(err);
    }
  });

  router.post("/rollback", async (req, res, next) => {
    try {
      const commitSha = typeof req.body?.commitSha === "string" ? req.body.commitSha : undefined;
      const mode = store.getSnapshot().controller.mode;
      if (mode === "real") {
        res.json(await realReconciler.rollback(commitSha));
        return;
      }
      if (mode === "simulation") {
        res.json(await simulator.rollback(commitSha));
        return;
      }
      const body: ApiErrorResponse = {
        error: `Unsupported operating mode: ${String(mode)}`,
        code: "MODE_ERROR",
      };
      res.status(409).json(body);
    } catch (err) {
      if (err instanceof ConflictError || err instanceof ValidationError || err instanceof RealModeError) {
        sendError(res, err);
        return;
      }
      next(err);
    }
  });

  // Simulation endpoints
  router.post("/simulate/commit", (req, res) => {
    try {
      if (store.getSnapshot().desired.source === "git") {
        const errBody: ApiErrorResponse = {
          error:
            "Desired State is currently driven by a real Git repository. Commit changes in the Git repository instead of using simulated commits.",
          code: "MODE_ERROR",
        };
        res.status(409).json(errBody);
        return;
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.version !== "string") {
        throw new ValidationError("version is required and must be a string.");
      }
      const snapshot = simulator.commit({
        version: body.version,
        ...(typeof body.replicas === "number" ? { replicas: body.replicas } : {}),
        ...(body.env && typeof body.env === "object" && !Array.isArray(body.env)
          ? { env: body.env as Record<string, string> }
          : {}),
        ...(typeof body.message === "string" ? { message: body.message } : {}),
      });
      res.json(snapshot);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post("/simulate/drift", (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (
        (body.field !== "version" && body.field !== "replicas" && body.field !== "status") ||
        typeof body.value !== "string"
      ) {
        throw new ValidationError("field must be version|replicas|status and value must be a string.");
      }
      const snapshot = simulator.injectDrift({ field: body.field, value: body.value });
      res.json(snapshot);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post("/simulate/heal", async (_req, res, next) => {
    try {
      if (store.getSnapshot().controller.mode === "real") {
        const errBody: ApiErrorResponse = {
          error: "Simulated heal is disabled in Real Deployment Mode. Use POST /api/heal.",
          code: "MODE_ERROR",
        };
        res.status(409).json(errBody);
        return;
      }
      const snapshot = await simulator.heal();
      res.json(snapshot);
    } catch (err) {
      if (err instanceof ConflictError || err instanceof ValidationError) {
        sendError(res, err);
        return;
      }
      next(err);
    }
  });

  router.post("/simulate/reset", (_req, res) => {
    try {
      if (store.getSnapshot().controller.isBusy) {
        throw new ConflictError("Cannot reset while another operation is in progress.");
      }
      res.json(simulator.reset());
    } catch (err) {
      sendError(res, err);
    }
  });

  return router;
}

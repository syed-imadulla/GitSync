import { Router } from "express";
import type { HealthResponse } from "../types/api.js";

export function createHealthRouter(): Router {
  const router = Router();

  // Truthful Phase 1 probe: Git and Docker adapters are wired in Phases 4 and 5.
  router.get("/health", (_req, res) => {
    const payload: HealthResponse = {
      status: "ok",
      mode: "simulation",
      dockerConnected: false,
      gitConnected: false,
      uptimeSec: Math.floor(process.uptime()),
    };
    res.json(payload);
  });

  return router;
}

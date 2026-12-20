import express, { type Express } from "express";
import { createHealthRouter } from "./routes/health.js";
import { apiNotFoundHandler, errorHandler } from "./middleware/errorHandler.js";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.use("/api", createHealthRouter());
  app.use("/api", apiNotFoundHandler);
  app.use(errorHandler);

  return app;
}

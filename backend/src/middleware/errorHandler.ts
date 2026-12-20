import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ApiErrorResponse } from "../types/api.js";

export const apiNotFoundHandler: RequestHandler = (_req, res) => {
  const body: ApiErrorResponse = {
    error: "API endpoint not found",
    code: "NOT_FOUND",
  };
  res.status(404).json(body);
};

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err && typeof err === "object" && "type" in err && err.type === "entity.parse.failed") {
    const body: ApiErrorResponse = {
      error: "Invalid JSON payload",
      code: "VALIDATION_ERROR",
    };
    res.status(400).json(body);
    return;
  }

  console.error("[backend] unhandled error:", err instanceof Error ? err.message : "unknown error");
  const body: ApiErrorResponse = {
    error: "Internal server error",
    code: "INTERNAL_ERROR",
  };
  res.status(500).json(body);
};

import type { HealthResponse } from "../types/api";

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch("/api/health", { signal });
  if (!res.ok) {
    throw new Error(`Health check failed (HTTP ${res.status})`);
  }

  const data = (await res.json()) as Partial<HealthResponse>;
  if (
    data.status !== "ok" ||
    (data.mode !== "simulation" && data.mode !== "real") ||
    typeof data.dockerConnected !== "boolean" ||
    typeof data.gitConnected !== "boolean" ||
    typeof data.uptimeSec !== "number"
  ) {
    throw new Error("Invalid health response payload");
  }

  return data as HealthResponse;
}

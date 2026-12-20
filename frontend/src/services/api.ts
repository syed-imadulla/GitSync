import type { HealthResponse } from "../types/api";
import type { SystemSnapshot } from "../types/dashboard";

async function parseJsonOrThrow<T>(res: Response, fallback: string): Promise<T> {
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) {
    throw new Error(data?.error || `${fallback} (HTTP ${res.status})`);
  }
  if (!data) {
    throw new Error("Empty response from backend");
  }
  return data;
}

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

export async function fetchState(signal?: AbortSignal): Promise<SystemSnapshot> {
  const res = await fetch("/api/state", { signal });
  return parseJsonOrThrow<SystemSnapshot>(res, "Failed to load GitSync state");
}

async function postJson<T>(url: string, body: Record<string, unknown>, fallback: string): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseJsonOrThrow<T>(res, fallback);
}

export const gitSyncApi = {
  commit: (input: { version: string; replicas?: number; message?: string }) =>
    postJson<SystemSnapshot>("/api/simulate/commit", input, "Commit failed"),
  reconcile: () => postJson<SystemSnapshot>("/api/reconcile", { trigger: "manual" }, "Reconcile failed"),
  drift: (field: "version" | "replicas" | "status", value: string) =>
    postJson<SystemSnapshot>("/api/simulate/drift", { field, value }, "Drift injection failed"),
  heal: () => postJson<SystemSnapshot>("/api/simulate/heal", {}, "Self-heal failed"),
  rollback: (commitSha?: string) =>
    postJson<SystemSnapshot>("/api/rollback", commitSha ? { commitSha } : {}, "Rollback failed"),
  reset: () => postJson<SystemSnapshot>("/api/simulate/reset", {}, "Reset failed"),
  pollGit: () => postJson<SystemSnapshot>("/api/git/poll", {}, "Git poll failed"),
  unpinGit: () => postJson<SystemSnapshot>("/api/git/unpin", {}, "Failed to resume branch tracking"),
  setMode: (mode: "simulation" | "real") =>
    postJson<SystemSnapshot>("/api/mode", { mode }, "Mode switch failed"),
  inspectDocker: () => postJson<SystemSnapshot>("/api/docker/inspect", {}, "Docker inspect failed"),
  updateSettings: (input: { autoSync?: boolean; pollIntervalMs?: number; simulateNextFailure?: boolean }) =>
    postJson<SystemSnapshot>("/api/settings", input, "Failed to update settings"),
};

import type { ObservedService } from "../../types/domain.js";

export const CONTAINER_ID_RE = /^[0-9a-f]{12,64}$/i;

export interface ComposePsEntry {
  ID: string;
  Service: string;
  Project?: string;
  Image?: string;
  State?: string;
  Health?: string;
  ExitCode?: number;
}

export function parseComposePsJson(raw: string): ComposePsEntry[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed) as unknown[];
    return parsed.filter(isComposePsEntry);
  }

  // Compose v2 outputs newline-delimited JSON objects.
  const entries: ComposePsEntry[] = [];
  for (const line of trimmed.split("\n")) {
    const l = line.trim();
    if (!l) continue;
    const parsed: unknown = JSON.parse(l);
    if (isComposePsEntry(parsed)) {
      entries.push(parsed);
    }
  }
  return entries;
}

function isComposePsEntry(value: unknown): value is ComposePsEntry {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.ID === "string" &&
    CONTAINER_ID_RE.test(obj.ID) &&
    typeof obj.Service === "string" &&
    obj.Service.length > 0
  );
}

export function mapContainerStatus(state?: string): ObservedService["containerStatus"] {
  switch ((state ?? "").toLowerCase()) {
    case "running":
      return "running";
    case "restarting":
      return "restarting";
    case "exited":
    case "created":
    case "paused":
      return "stopped";
    case "dead":
      return "failed";
    default:
      return "missing";
  }
}

export function mapContainerHealth(
  health?: string,
  containerStatus?: ObservedService["containerStatus"]
): ObservedService["health"] {
  const h = (health ?? "").toLowerCase();
  if (h === "healthy") return "healthy";
  if (h === "unhealthy") return "unhealthy";
  if (h === "starting") return "starting";
  return containerStatus === "running" ? "healthy" : "unknown";
}

export function extractVersionFromImageOrLabel(
  labelVersion: string | undefined,
  image: string | undefined
): string {
  if (labelVersion && labelVersion.trim()) {
    return labelVersion.trim();
  }
  if (image && image.includes(":")) {
    return image.slice(image.lastIndexOf(":") + 1);
  }
  return "unknown";
}

export async function probeAppVersion(port: number, timeoutMs = 3000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/version`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: unknown };
    return typeof data.version === "string" ? data.version : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

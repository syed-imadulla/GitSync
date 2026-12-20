import { createHash } from "node:crypto";
import type { ActualState, DesiredState, ServiceConfig, StateDiffItem } from "../../types/domain.js";

function normalizeEnv(env: Record<string, string>): string {
  return Object.keys(env)
    .sort()
    .map((k) => `${k}=${env[k] ?? ""}`)
    .join(";");
}

export function computeConfigHash(services: readonly ServiceConfig[]): string {
  const canonical = [...services]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => `${s.name}|${s.image}|${s.version}|${s.replicas}|${s.port}|${normalizeEnv(s.env)}`)
    .join("\n");
  return `sha256:${createHash("sha256").update(canonical).digest("hex").slice(0, 8)}`;
}

export function computeDiff(desired: DesiredState, actual: ActualState): StateDiffItem[] {
  const diffs: StateDiffItem[] = [];
  const actualByName = new Map(actual.services.map((s) => [s.name, s]));
  const desiredByName = new Map(desired.services.map((s) => [s.name, s]));

  for (const d of desired.services) {
    const a = actualByName.get(d.name);
    if (!a) {
      diffs.push({
        service: d.name,
        field: "presence",
        desired: "running",
        actual: "missing",
        kind: "added",
      });
      continue;
    }

    if (d.version !== a.version) {
      diffs.push({
        service: d.name,
        field: "version",
        desired: d.version,
        actual: a.version,
        kind: "modified",
      });
    }
    if (d.replicas !== a.replicas) {
      diffs.push({
        service: d.name,
        field: "replicas",
        desired: String(d.replicas),
        actual: String(a.replicas),
        kind: "modified",
      });
    }
    if (normalizeEnv(d.env) !== normalizeEnv(a.env)) {
      diffs.push({
        service: d.name,
        field: "env",
        desired: normalizeEnv(d.env) || "(empty)",
        actual: normalizeEnv(a.env) || "(empty)",
        kind: "modified",
      });
    }
    if (a.containerStatus !== "running") {
      diffs.push({
        service: d.name,
        field: "status",
        desired: "running",
        actual: a.containerStatus,
        kind: "modified",
      });
    }
    if (a.health !== "healthy") {
      diffs.push({
        service: d.name,
        field: "health",
        desired: "healthy",
        actual: a.health,
        kind: "modified",
      });
    }
  }

  for (const a of actual.services) {
    if (!desiredByName.has(a.name)) {
      diffs.push({
        service: a.name,
        field: "presence",
        desired: "absent",
        actual: a.containerStatus,
        kind: "removed",
      });
    }
  }

  return diffs;
}

export function isStateSynced(diff: readonly StateDiffItem[]): boolean {
  return diff.length === 0;
}

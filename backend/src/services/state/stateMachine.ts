import type { ControllerPhase } from "../../types/domain.js";

const ALLOWED_TRANSITIONS: Record<ControllerPhase, readonly ControllerPhase[]> = {
  idle: ["idle", "detecting", "diffing", "drifted", "healing", "rolling_back", "synced"],
  detecting: ["diffing", "failed", "idle"],
  diffing: ["synced", "drifted", "reconciling", "failed"],
  reconciling: ["deploying", "synced", "failed"],
  deploying: ["synced", "failed"],
  synced: ["synced", "detecting", "diffing", "drifted", "healing", "rolling_back", "idle"],
  drifted: ["drifted", "detecting", "diffing", "reconciling", "healing", "rolling_back", "synced"],
  healing: ["deploying", "synced", "failed"],
  rolling_back: ["deploying", "synced", "failed"],
  failed: ["failed", "detecting", "diffing", "reconciling", "healing", "rolling_back", "synced", "idle"],
};

export function canTransition(from: ControllerPhase, to: ControllerPhase): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: ControllerPhase, to: ControllerPhase): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid controller transition: ${from} -> ${to}`);
  }
}

import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Clock,
  Info,
  XCircle,
} from "lucide-react";
import type { SyncStatus } from "../../types/dashboard";

export type BadgeTone = "synced" | "syncing" | "drifted" | "failed" | "preview" | "neutral";

const TONE_CLASSES: Record<BadgeTone, string> = {
  synced: "border-[#4b6749] bg-[#243123] text-[var(--status-synced)]",
  syncing: "border-[var(--border-accent)] bg-[var(--bg-selected)] text-[var(--status-syncing)]",
  drifted: "border-[#6e562b] bg-[#312819] text-[var(--status-drifted)]",
  failed: "border-[#6e3730] bg-[#321f1c] text-[var(--status-failed)]",
  preview: "border-[var(--border-accent)] bg-[#35231b] text-[var(--accent-secondary)]",
  neutral: "border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] text-[var(--text-secondary)]",
};

const TONE_ICON = {
  synced: CheckCircle2,
  syncing: Clock,
  drifted: AlertTriangle,
  failed: XCircle,
  preview: Info,
  neutral: CircleDashed,
} as const;

export function syncStatusMeta(status: SyncStatus): { tone: BadgeTone; label: string } {
  switch (status) {
    case "synced":
      return { tone: "synced", label: "Synced" };
    case "out_of_sync":
      return { tone: "drifted", label: "Out of Sync" };
    case "drifted":
      return { tone: "drifted", label: "Drifted" };
    case "syncing":
      return { tone: "syncing", label: "Syncing" };
    case "failed":
      return { tone: "failed", label: "Failed" };
    default:
      return { tone: "neutral", label: "Unknown" };
  }
}

interface BadgeProps {
  tone?: BadgeTone;
  label: string;
  compact?: boolean;
}

export function Badge({ tone = "neutral", label, compact = false }: BadgeProps) {
  const Icon = TONE_ICON[tone];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      } ${TONE_CLASSES[tone]}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}

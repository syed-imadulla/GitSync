import {
  Activity,
  GitBranch,
  Menu,
  PanelRight,
  RefreshCw,
  Settings,
} from "lucide-react";
import { Badge, syncStatusMeta } from "../../components/common/Badge";
import type { SystemSnapshot } from "../../types/dashboard";

interface TopBarProps {
  snapshot: SystemSnapshot;
  onSelectRepo: () => void;
  onSyncNow: () => void;
  onOpenActivity: () => void;
  onOpenSettings: () => void;
  onOpenExplorer: () => void;
  onOpenInspector: () => void;
}

export function TopBar({
  snapshot,
  onSelectRepo,
  onSyncNow,
  onOpenActivity,
  onOpenSettings,
  onOpenExplorer,
  onOpenInspector,
}: TopBarProps) {
  const { desired, controller, activity } = snapshot;
  const statusMeta = syncStatusMeta(controller.syncStatus);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 lg:px-4">
      {/* Left: Brand */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenExplorer}
          aria-label="Open system explorer"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--bg-selected)]">
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none">
            <polygon points="12,3 20,7.5 12,12 4,7.5" fill="var(--cream-top)" />
            <polygon points="4,7.5 12,12 12,21 4,16.5" fill="var(--accent-primary)" />
            <polygon points="12,12 20,7.5 20,16.5 12,21" fill="var(--stone-side)" />
          </svg>
        </div>

        <span className="hidden truncate text-sm font-semibold tracking-tight text-[var(--text-primary)] min-[400px]:inline">
          GitSync
        </span>

        <button
          type="button"
          onClick={onSelectRepo}
          className="hidden items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2 py-1 font-[var(--font-mono)] text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] md:inline-flex"
        >
          <GitBranch className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
          {desired.repository} ({desired.branch})
        </button>
      </div>

      {/* Right: One global status + Sync Now + Activity + Settings */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <span className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2 py-0.5 font-[var(--font-mono)] text-[10px] tracking-wide text-[var(--accent-secondary)] uppercase sm:inline">
          {snapshot.controller.mode === "real" && snapshot.actual.source === "docker"
            ? "LIVE GIT · REAL DOCKER"
            : snapshot.desired.source === "git"
              ? "LIVE GIT · SIM RUNTIME"
              : "SIMULATION"}
        </span>

        <Badge tone={statusMeta.tone} label={statusMeta.label} compact />

        <button
          type="button"
          disabled={controller.isBusy}
          onClick={onSyncNow}
          className="hidden h-8 items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 text-xs font-semibold text-[#1a1816] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:inline-flex"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${controller.isBusy ? "animate-spin" : ""}`} aria-hidden="true" />
          {controller.isBusy ? "Syncing..." : "Sync Now"}
        </button>

        <button
          type="button"
          onClick={onOpenActivity}
          aria-label={`Open activity history (${activity.length} events)`}
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 text-xs text-[var(--text-primary)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)]"
        >
          <Activity className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span className="hidden md:inline font-[var(--font-mono)] text-[10px] text-[var(--text-secondary)]">
            {activity.length}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings and system status"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenInspector}
          aria-label="Open inspector"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] xl:hidden"
        >
          <PanelRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

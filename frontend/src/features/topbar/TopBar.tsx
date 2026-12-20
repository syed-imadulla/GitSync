import {
  Activity,
  GitBranch,
  GitCommitHorizontal,
  Info,
  Menu,
  PanelRight,
  RefreshCw,
  Settings,
  Unplug,
} from "lucide-react";
import { Badge } from "../../components/common/Badge";
import type { SystemSnapshot } from "../../types/dashboard";

interface TopBarProps {
  snapshot: SystemSnapshot;
  onSelectRepo: () => void;
  onOpenActivity: () => void;
  onOpenSettings: () => void;
  onOpenExplorer: () => void;
  onOpenInspector: () => void;
}

export function TopBar({
  snapshot,
  onSelectRepo,
  onOpenActivity,
  onOpenSettings,
  onOpenExplorer,
  onOpenInspector,
}: TopBarProps) {
  const { desired, controller, activity, system } = snapshot;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 lg:px-4">
      {/* Left: Brand + mobile explorer trigger */}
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
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            aria-hidden="true"
            fill="none"
          >
            <polygon points="12,3 20,7.5 12,12 4,7.5" fill="var(--cream-top)" />
            <polygon points="4,7.5 12,12 12,21 4,16.5" fill="var(--accent-primary)" />
            <polygon points="12,12 20,7.5 20,16.5 12,21" fill="var(--stone-side)" />
          </svg>
        </div>

        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            GitSync
          </div>
          <div className="hidden truncate text-[11px] text-[var(--text-muted)] sm:block">
            GitOps Control Center
          </div>
        </div>
      </div>

      {/* Center: Repo / branch / connection / mode preview */}
      <div className="hidden min-w-0 items-center gap-2 md:flex">
        <button
          type="button"
          onClick={onSelectRepo}
          className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 py-1 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)]"
        >
          <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
          <span className="truncate font-[var(--font-mono)]">{desired.repository}</span>
          <span className="text-[var(--text-muted)]">·</span>
          <GitBranch className="h-3 w-3 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
          <span className="font-[var(--font-mono)] text-[var(--text-secondary)]">{desired.branch}</span>
        </button>

        <span
          className="hidden items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] xl:inline-flex"
          title="Live GitHub integration connects in Phase 4"
        >
          <Unplug className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
          {system.gitConnected ? "Git Connected" : "Git Offline (Preview)"}
        </span>

        <Badge tone="preview" label="UI PREVIEW" compact />
      </div>

      {/* Right: Sync controls & drawers */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          disabled
          aria-pressed={controller.autoSync}
          title="Auto-sync toggle connects to the backend controller in Phase 3"
          className="hidden cursor-not-allowed items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 py-1 text-xs text-[var(--text-muted)] opacity-75 xl:inline-flex"
        >
          <span
            className="h-2 w-2 rounded-full bg-[var(--accent-secondary)]"
            aria-hidden="true"
          />
          Auto-Sync: {controller.autoSync ? "On" : "Off"}
        </button>

        <button
          type="button"
          disabled
          title="Manual reconciliation connects to POST /api/reconcile in Phase 3"
          className="hidden cursor-not-allowed items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--bg-selected)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] opacity-70 sm:inline-flex"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          Sync Now
        </button>

        <button
          type="button"
          onClick={onOpenActivity}
          aria-label={`Open activity timeline (${activity.length} preview events)`}
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)]"
        >
          <Activity className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span className="hidden sm:inline">Activity</span>
          <span className="rounded bg-[var(--bg-selected)] px-1.5 py-0.5 font-[var(--font-mono)] text-[10px] text-[var(--accent-secondary)]">
            {activity.length}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings and system status"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenInspector}
          aria-label="Open live inspector"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] xl:hidden"
        >
          <PanelRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <span className="sr-only md:hidden">
          <Info className="h-3 w-3" /> UI Preview Mode
        </span>
      </div>
    </header>
  );
}

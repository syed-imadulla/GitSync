import {
  AlertTriangle,
  FileEdit,
  GitCommitHorizontal,
  HeartPulse,
  Play,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import type { SystemSnapshot } from "../../types/dashboard";

interface SimulatorBarProps {
  snapshot: SystemSnapshot;
  onOpenConfigDraft: () => void;
}

const DISABLED_TOOLTIP = "Backend simulator connects in Phase 3 (preview-only UI in Phase 2)";

export function SimulatorBar({ snapshot, onOpenConfigDraft }: SimulatorBarProps) {
  const { desired, actual } = snapshot;

  return (
    <footer
      aria-label="Deployment simulator controls"
      className="flex min-h-[60px] shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 lg:flex-nowrap lg:px-4"
    >
      {/* Left: Context */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--bg-selected)] text-[var(--accent-primary)]">
          <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <span>Simulator Preview</span>
            <span>·</span>
            <span className="font-[var(--font-mono)]">{desired.commit.shortSha}</span>
          </div>
          <div className="truncate text-xs font-medium text-[var(--text-primary)]">
            Desired v{desired.appVersion} / Actual v{actual.appVersion}
          </div>
        </div>
      </div>

      {/* Center: Scrollable controls */}
      <div className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
        <label className="sr-only" htmlFor="preview-version-select">
          Target application version (preview only)
        </label>
        <select
          id="preview-version-select"
          disabled
          defaultValue={desired.appVersion}
          title={DISABLED_TOOLTIP}
          className="h-8 cursor-not-allowed rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2 font-[var(--font-mono)] text-xs text-[var(--text-muted)] opacity-75"
        >
          <option value="1.0.0">v1.0.0</option>
          <option value="1.1.0">v1.1.0</option>
          <option value="1.2.0">v1.2.0</option>
          <option value="2.0.0">v2.0.0</option>
        </select>

        <button
          type="button"
          disabled
          title={DISABLED_TOOLTIP}
          className="inline-flex h-8 shrink-0 cursor-not-allowed items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 text-xs text-[var(--text-muted)] opacity-70"
        >
          <GitCommitHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Commit
        </button>

        <button
          type="button"
          onClick={onOpenConfigDraft}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)]"
        >
          <FileEdit className="h-3.5 w-3.5 text-[var(--accent-secondary)]" aria-hidden="true" />
          Edit Config
        </button>

        <button
          type="button"
          disabled
          title={DISABLED_TOOLTIP}
          className="inline-flex h-8 shrink-0 cursor-not-allowed items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 text-xs text-[var(--text-muted)] opacity-70"
        >
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          Inject Drift
        </button>

        <button
          type="button"
          disabled
          title={DISABLED_TOOLTIP}
          className="inline-flex h-8 shrink-0 cursor-not-allowed items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 text-xs text-[var(--text-muted)] opacity-70"
        >
          <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
          Self-Heal
        </button>

        <button
          type="button"
          disabled
          title={DISABLED_TOOLTIP}
          className="inline-flex h-8 shrink-0 cursor-not-allowed items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 text-xs text-[var(--text-muted)] opacity-70"
        >
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          Test Fail
        </button>

        <button
          type="button"
          disabled
          title={DISABLED_TOOLTIP}
          className="inline-flex h-8 shrink-0 cursor-not-allowed items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 text-xs text-[var(--text-muted)] opacity-70"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Rollback
        </button>
      </div>

      {/* Right: Primary preview CTA */}
      <div className="flex shrink-0 items-center gap-2">
        <span className="hidden text-[10px] text-[var(--text-muted)] xl:inline">
          Actions enabled in Phase 3
        </span>
        <button
          type="button"
          disabled
          title={DISABLED_TOOLTIP}
          className="inline-flex h-8 shrink-0 cursor-not-allowed items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-[#1a1816] opacity-75"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          Reconcile
        </button>
      </div>
    </footer>
  );
}

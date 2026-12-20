import { useState } from "react";
import { GitCommitHorizontal, Play, SlidersHorizontal } from "lucide-react";
import type { SystemSnapshot } from "../../types/dashboard";

interface SimulatorBarProps {
  snapshot: SystemSnapshot;
  onCommit: (version: string) => void;
  onPollGit: () => void;
  onSync: () => void;
  onOpenDemoTools: () => void;
}

const VERSIONS = ["1.0.0", "1.1.0", "1.2.0", "2.0.0"] as const;

export function SimulatorBar({
  snapshot,
  onCommit,
  onPollGit,
  onSync,
  onOpenDemoTools,
}: SimulatorBarProps) {
  const { desired, controller } = snapshot;
  const isGitAuthoritative = desired.source === "git";
  const [selectedVersion, setSelectedVersion] = useState<string>(
    desired.appVersion === "1.0.0" ? "1.1.0" : desired.appVersion
  );

  const busy = controller.isBusy;

  return (
    <footer
      aria-label="Primary GitOps workflow controls"
      className="flex min-h-[60px] shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 lg:flex-nowrap lg:px-4"
    >
      {/* Left: Simple guided workflow */}
      <div className="flex flex-wrap items-center gap-2">
        {isGitAuthoritative ? (
          <button
            type="button"
            disabled={busy}
            onClick={onPollGit}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--bg-selected)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[#573123] disabled:opacity-50"
          >
            <GitCommitHorizontal className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            Check Git for Updates
          </button>
        ) : (
          <>
            <span className="hidden text-[11px] font-medium text-[var(--text-muted)] md:inline">
              1. Version
            </span>
            <label className="sr-only" htmlFor="version-select">
              Choose target application version
            </label>
            <select
              id="version-select"
              value={selectedVersion}
              disabled={busy}
              onChange={(e) => setSelectedVersion(e.target.value)}
              className="h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 font-[var(--font-mono)] text-xs text-[var(--text-primary)] disabled:opacity-50"
            >
              {VERSIONS.map((v) => (
                <option key={v} value={v}>
                  v{v}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={busy}
              onClick={() => onCommit(selectedVersion)}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--bg-selected)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[#573123] disabled:opacity-50"
            >
              <GitCommitHorizontal className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              2. Commit Change
            </button>
          </>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={onSync}
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-[#1a1816] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          {isGitAuthoritative ? (busy ? "Syncing..." : "Sync Now") : `3. ${busy ? "Syncing..." : "Sync Now"}`}
        </button>
      </div>

      {/* Right: Secondary Demo Tools trigger */}
      <div className="flex items-center gap-2">
        <span className="hidden font-[var(--font-mono)] text-[10px] text-[var(--text-muted)] lg:inline">
          rev #{snapshot.revision} · {desired.commit.shortSha}
        </span>
        <button
          type="button"
          onClick={onOpenDemoTools}
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-3 text-xs text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-secondary)]" aria-hidden="true" />
          Demo Tools
        </button>
      </div>
    </footer>
  );
}

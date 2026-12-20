import { useState } from "react";
import { AlertTriangle, HeartPulse, RotateCcw, ShieldAlert, Trash2 } from "lucide-react";
import { Drawer } from "../../components/common/Drawer";
import type { SystemSnapshot } from "../../types/dashboard";

interface DemoToolsDrawerProps {
  open: boolean;
  onClose: () => void;
  snapshot: SystemSnapshot;
  onInjectDrift: (field: "version" | "replicas" | "status", value: string) => void;
  onHeal: () => void;
  onToggleFailNext: (next: boolean) => void;
  onToggleAutoSync: (next: boolean) => void;
  onRollback: () => void;
  onReset: () => void;
}

export function DemoToolsDrawer({
  open,
  onClose,
  snapshot,
  onInjectDrift,
  onHeal,
  onToggleFailNext,
  onToggleAutoSync,
  onRollback,
  onReset,
}: DemoToolsDrawerProps) {
  const [confirmingRollback, setConfirmingRollback] = useState(false);
  const busy = snapshot.controller.isBusy;
  const failNext = snapshot.controller.simulateNextFailure;
  const autoSync = snapshot.controller.autoSync;
  const isReal = snapshot.controller.mode === "real";
  const previousCommit =
    snapshot.commits.find((c) => c.sha !== snapshot.desired.commit.sha) ?? snapshot.commits[0];
  const targetVersion =
    snapshot.deployments.find(
      (d) => d.status === "succeeded" && d.commitSha !== snapshot.desired.commit.shortSha
    )?.toVersion ?? "previous";

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Demo Tools"
      subtitle="Advanced GitOps failure, drift, and recovery scenarios"
      side="right"
    >
      <div className="space-y-4">
        <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-3.5">
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">Automation</h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            When enabled, GitSync automatically applies new commits and fixes drift.
          </p>
          <button
            type="button"
            disabled={busy}
            aria-pressed={autoSync}
            onClick={() => onToggleAutoSync(!autoSync)}
            className={`mt-3 flex w-full items-center justify-between rounded-[var(--radius-sm)] border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
              autoSync
                ? "border-[var(--border-accent)] bg-[var(--bg-selected)] text-[var(--text-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <span>Auto-Sync</span>
            <span className="font-[var(--font-mono)]">{autoSync ? "ON" : "OFF"}</span>
          </button>
        </section>

        <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-3.5">
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">Test Unexpected Drift</h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Drift happens when the running app changes without a Git commit.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onInjectDrift("status", "stopped")}
              className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[#6e562b] bg-[#312819] px-3 py-2 text-xs font-medium text-[var(--status-drifted)] hover:bg-[#3b301d] disabled:opacity-50"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Stop Running Container (Inject Drift)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onHeal}
              className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[#4b6749] bg-[#243123] px-3 py-2 text-xs font-medium text-[var(--status-synced)] hover:bg-[#2c3c2b] disabled:opacity-50"
            >
              <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
              Self-Heal (Restore to Git)
            </button>
          </div>
        </section>

        <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-3.5">
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">Test Failure & Rollback</h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Make the next update fail so you can verify your previous version stays safe.
          </p>
          <div className="mt-3 space-y-2">
            <button
              type="button"
              disabled={busy}
              aria-pressed={failNext}
              onClick={() => onToggleFailNext(!failNext)}
              className={`flex w-full items-center justify-between rounded-[var(--radius-sm)] border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
                failNext
                  ? "border-[#6e3730] bg-[#321f1c] text-[var(--status-failed)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <span className="flex items-center gap-2">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Simulate Next Failure
              </span>
              <span className="font-[var(--font-mono)]">{failNext ? "ARMED" : "OFF"}</span>
            </button>

            {confirmingRollback ? (
              <div
                role="alertdialog"
                aria-label="Confirm rollback"
                className="rounded-[var(--radius-sm)] border border-[#6e562b] bg-[#312819] p-3 text-xs"
              >
                <div className="font-semibold text-[var(--text-primary)]">
                  Restore application version {targetVersion}?
                </div>
                <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                  {isReal
                    ? `GitSync will deploy historical commit ${previousCommit?.shortSha ?? "(previous)"} via Docker Compose and pin it until you resume branch tracking.`
                    : `GitSync will roll back your simulated stack from v${snapshot.actual.appVersion} to commit ${previousCommit?.shortSha ?? "(previous)"}.`}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingRollback(false)}
                    className="flex-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setConfirmingRollback(false);
                      onRollback();
                    }}
                    className="flex-1 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-2.5 py-1.5 text-[11px] font-semibold text-[#1a1816] hover:opacity-90 disabled:opacity-50"
                  >
                    Confirm Rollback
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmingRollback(true)}
                className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[var(--accent-secondary)]" aria-hidden="true" />
                {isReal
                  ? "Rollback Real Docker (Pin Previous Commit)"
                  : "Rollback Simulated Stack"}
              </button>
            )}
          </div>
        </section>

        <section className="border-t border-[var(--border-subtle)] pt-3">
          <button
            type="button"
            disabled={busy}
            onClick={onReset}
            className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-muted)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Demo to v1.0.0
          </button>
        </section>
      </div>
    </Drawer>
  );
}

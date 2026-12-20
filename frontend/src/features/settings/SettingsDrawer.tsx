import { CheckCircle2, XCircle } from "lucide-react";
import { Drawer } from "../../components/common/Drawer";
import type { HealthResponse } from "../../types/api";
import type { SystemSnapshot } from "../../types/dashboard";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  snapshot: SystemSnapshot;
  backendHealth: HealthResponse | null;
  backendError: string | null;
  onSetMode?: (mode: "simulation" | "real") => void;
  onUnpinGit?: () => void;
}

export function SettingsDrawer({
  open,
  onClose,
  snapshot,
  backendHealth,
  backendError,
  onSetMode,
  onUnpinGit,
}: SettingsDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Settings & System Status"
      subtitle="Live simulation mode and operating boundaries"
      side="right"
    >
      <div className="space-y-4">
        <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-3">
          <h3 className="mb-2 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Backend Health Probe (/api/health)
          </h3>
          {backendHealth ? (
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-2 text-[var(--status-synced)]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Connected — status: {backendHealth.status}</span>
              </div>
              <dl className="grid grid-cols-2 gap-1.5 pt-1 font-[var(--font-mono)] text-[11px] text-[var(--text-secondary)]">
                <div>mode: {backendHealth.mode}</div>
                <div>uptime: {backendHealth.uptimeSec}s</div>
                <div>git: {String(backendHealth.gitConnected)}</div>
                <div>docker: {String(backendHealth.dockerConnected)}</div>
              </dl>
            </div>
          ) : (
            <div className="flex items-start gap-2 text-xs text-[var(--status-failed)]">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{backendError ?? "Backend health unavailable (preview UI still works offline)."}</span>
            </div>
          )}
        </section>

        <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-3 text-xs">
          <h3 className="mb-2 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Git Repository Status
          </h3>
          {snapshot.system.gitStatus ? (
            <dl className="space-y-1 text-[11px] text-[var(--text-secondary)]">
              <div className="flex justify-between gap-2">
                <span>Source type</span>
                <span className="font-[var(--font-mono)] text-[var(--text-primary)]">
                  {snapshot.system.gitStatus.sourceType === "github"
                    ? "GitHub HTTPS"
                    : snapshot.system.gitStatus.sourceType === "local"
                      ? "Local Git"
                      : "Not configured"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Connected</span>
                <span className="font-[var(--font-mono)] text-[var(--text-primary)]">
                  {String(snapshot.system.gitStatus.connected)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Branch</span>
                <span className="font-[var(--font-mono)] text-[var(--text-primary)]">
                  {snapshot.system.gitStatus.branch ?? "—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Token configured</span>
                <span className="font-[var(--font-mono)] text-[var(--text-primary)]">
                  {snapshot.system.gitStatus.authConfigured ? "yes (hidden)" : "no"}
                </span>
              </div>
              {snapshot.system.gitStatus.pinnedCommitSha && (
                <div className="mt-2 rounded-[var(--radius-sm)] border border-[#6e562b] bg-[#312819] p-2 text-[var(--status-drifted)]">
                  <div>
                    Pinned to rollback commit{" "}
                    <span className="font-[var(--font-mono)]">
                      {snapshot.system.gitStatus.pinnedCommitSha.slice(0, 7)}
                    </span>
                    . Branch tracking is paused.
                  </div>
                  {onUnpinGit && (
                    <button
                      type="button"
                      onClick={onUnpinGit}
                      className="mt-2 w-full rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--bg-selected)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[#573123]"
                    >
                      Resume branch tracking
                    </button>
                  )}
                </div>
              )}
              {snapshot.system.gitStatus.hasUncommittedChanges && (
                <p className="mt-2 rounded-[var(--radius-sm)] border border-[#6e562b] bg-[#312819] p-2 text-[var(--status-drifted)]">
                  Uncommitted changes detected in local repo. GitSync only reads committed revisions.
                </p>
              )}
              {snapshot.system.gitStatus.error && (
                <p className="mt-2 rounded-[var(--radius-sm)] border border-[#6e3730] bg-[#321f1c] p-2 text-[var(--status-failed)]">
                  {snapshot.system.gitStatus.error}
                </p>
              )}
            </dl>
          ) : (
            <p className="font-[var(--font-mono)] text-[11px] text-[var(--cream-highlight)]">
              {snapshot.system.repoPathLabel}
            </p>
          )}
          <p className="mt-2 text-[var(--text-muted)]">
            Runtime source: <span className="font-[var(--font-mono)] text-[var(--text-primary)]">{snapshot.actual.source}</span>
          </p>
          {onSetMode && (
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => onSetMode("simulation")}
                className={`flex-1 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-[11px] font-medium ${
                  snapshot.controller.mode === "simulation"
                    ? "border-[var(--border-accent)] bg-[var(--bg-selected)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                Simulation
              </button>
              <button
                type="button"
                onClick={() => onSetMode("real")}
                className={`flex-1 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-[11px] font-medium ${
                  snapshot.controller.mode === "real"
                    ? "border-[var(--border-accent)] bg-[var(--bg-selected)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                Real Docker
              </button>
            </div>
          )}
        </section>

        <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-3 text-xs">
          <h3 className="mb-2 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Security Posture
          </h3>
          <ul className="list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
            <li>No secrets or tokens exposed to browser bundles.</li>
            <li>Docker Engine is never exposed directly to the UI.</li>
            <li>Backend binds to 127.0.0.1 by default.</li>
          </ul>
        </section>
      </div>
    </Drawer>
  );
}

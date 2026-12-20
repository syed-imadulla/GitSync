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
}

export function SettingsDrawer({
  open,
  onClose,
  snapshot,
  backendHealth,
  backendError,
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
            Repository Boundary
          </h3>
          <p className="font-[var(--font-mono)] text-[11px] text-[var(--cream-highlight)]">
            {snapshot.system.repoPathLabel}
          </p>
          <p className="mt-1.5 text-[var(--text-secondary)]">
            Real GitHub polling arrives in Phase 4. Docker Compose deployments arrive in Phase 5.
            Operating-mode switching is disabled in Phase 2.
          </p>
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

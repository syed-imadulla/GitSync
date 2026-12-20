import { Drawer } from "../../components/common/Drawer";
import type { SystemSnapshot } from "../../types/dashboard";

interface ConfigDraftDrawerProps {
  open: boolean;
  onClose: () => void;
  snapshot: SystemSnapshot;
}

export function ConfigDraftDrawer({ open, onClose, snapshot }: ConfigDraftDrawerProps) {
  const composeFile = snapshot.desired.rawConfigFiles.find((f) => f.path === "gitsync.yaml");

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Configuration Preview (Read-Only)"
      subtitle="Draft editing and simulated commits connect in Phase 3"
      side="bottom"
    >
      <div className="mx-auto max-w-3xl space-y-3">
        <p className="rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[#35231b] px-3 py-2 text-xs text-[var(--accent-secondary)]">
          Phase 2 preview only — this manifest is read-only and does not commit or deploy changes.
        </p>
        <pre className="overflow-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-4 font-[var(--font-mono)] text-xs leading-relaxed text-[var(--cream-highlight)]">
          {composeFile?.content ?? "# No configuration file in preview fixture"}
        </pre>
      </div>
    </Drawer>
  );
}

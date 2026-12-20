import { Drawer } from "../../components/common/Drawer";
import { Badge } from "../../components/common/Badge";
import type { ActivityFilter, SystemSnapshot } from "../../types/dashboard";

interface ActivityDrawerProps {
  open: boolean;
  onClose: () => void;
  snapshot: SystemSnapshot;
  filter: ActivityFilter;
  onFilterChange: (filter: ActivityFilter) => void;
}

const FILTERS: Array<{ id: ActivityFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "git", label: "Git" },
  { id: "reconcile", label: "Reconcile" },
  { id: "deploy", label: "Deploy" },
  { id: "drift", label: "Drift" },
  { id: "error", label: "Error" },
];

export function ActivityDrawer({
  open,
  onClose,
  snapshot,
  filter,
  onFilterChange,
}: ActivityDrawerProps) {
  const filtered =
    filter === "all"
      ? snapshot.activity
      : snapshot.activity.filter((evt) => evt.category === filter);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Activity Timeline"
      subtitle="Preview events (live SSE stream connects in Phase 3)"
      side="right"
    >
      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter activity events">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onFilterChange(f.id)}
              aria-pressed={active}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? "border-[var(--border-accent)] bg-[var(--bg-selected)] text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-4 text-center text-xs text-[var(--text-muted)]">
          No preview events match &ldquo;{filter}&rdquo;.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {filtered.map((evt) => {
            const tone =
              evt.severity === "success"
                ? "synced"
                : evt.severity === "warning"
                  ? "drifted"
                  : evt.severity === "error"
                    ? "failed"
                    : "neutral";
            return (
              <li
                key={evt.id}
                className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={tone} label={evt.category} compact />
                  <span className="font-[var(--font-mono)] text-[10px] text-[var(--text-muted)]">
                    {evt.timestamp.slice(11, 19)} UTC
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-primary)]">
                  {evt.message}
                </p>
                <div className="mt-1.5 flex items-center gap-2 font-[var(--font-mono)] text-[10px] text-[var(--text-muted)]">
                  <span>source: preview</span>
                  {evt.nodeId && <span>· node: {evt.nodeId}</span>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Drawer>
  );
}

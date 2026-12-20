import {
  Activity,
  Box,
  Database,
  FileCode2,
  GitBranch,
  History,
  Layers,
  Server,
} from "lucide-react";
import type { DashboardSelection, SystemSnapshot } from "../../types/dashboard";

interface SystemExplorerProps {
  snapshot: SystemSnapshot;
  selection: DashboardSelection;
  onSelect: (selection: DashboardSelection) => void;
  onOpenActivity: () => void;
}

function isSelected(a: DashboardSelection, b: DashboardSelection): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case "node":
      return b.kind === "node" && a.nodeId === b.nodeId;
    case "file":
      return b.kind === "file" && a.path === b.path;
    case "service":
      return b.kind === "service" && a.name === b.name;
    case "environment":
      return b.kind === "environment" && a.name === b.name;
    case "deployment":
      return b.kind === "deployment" && a.id === b.id;
  }
}

interface NavRowProps {
  active: boolean;
  label: string;
  meta?: string;
  icon: typeof Box;
  onClick: () => void;
}

function NavRow({ active, label, meta, icon: Icon, onClick }: NavRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      className={`group flex w-full items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-left text-xs transition-colors ${
        active
          ? "border-[var(--border-accent)] bg-[var(--bg-selected)] text-[var(--text-primary)]"
          : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      }`}
    >
      <span
        className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-full border ${
          active ? "border-[var(--accent-primary)]" : "border-[var(--stone-shadow)]"
        }`}
        aria-hidden="true"
      >
        {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />}
      </span>
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${
          active ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]"
        }`}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {meta && (
        <span className="shrink-0 font-[var(--font-mono)] text-[10px] text-[var(--text-muted)]">
          {meta}
        </span>
      )}
    </button>
  );
}

function SectionHeading({ children }: { children: string }) {
  return (
    <h3 className="mb-1 px-2 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
      {children}
    </h3>
  );
}

export function SystemExplorer({
  snapshot,
  selection,
  onSelect,
  onOpenActivity,
}: SystemExplorerProps) {
  const { desired, deployments, activity } = snapshot;
  const appServices = desired.services.filter((s) => s.role === "app");
  const infraServices = desired.services.filter((s) => s.role === "infra");

  return (
    <nav
      aria-label="System explorer"
      className="flex h-full flex-col justify-between bg-[var(--bg-panel)]"
    >
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-1 pb-2.5">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[var(--text-primary)] uppercase">
            <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            System Explorer
          </span>
          <span className="font-[var(--font-mono)] text-[10px] text-[var(--text-muted)]">
            {desired.services.length + desired.rawConfigFiles.length} res
          </span>
        </div>

        <section>
          <SectionHeading>Repository</SectionHeading>
          <NavRow
            active={isSelected(selection, { kind: "node", nodeId: "git-repo" })}
            label={desired.repository}
            meta={desired.commit.shortSha}
            icon={GitBranch}
            onClick={() => onSelect({ kind: "node", nodeId: "git-repo" })}
          />
        </section>

        <section>
          <SectionHeading>Config Files</SectionHeading>
          <div className="space-y-0.5">
            {desired.rawConfigFiles.map((file) => (
              <NavRow
                key={file.path}
                active={isSelected(selection, { kind: "file", path: file.path })}
                label={file.path}
                icon={FileCode2}
                onClick={() => onSelect({ kind: "file", path: file.path })}
              />
            ))}
          </div>
        </section>

        <section>
          <SectionHeading>Application Services</SectionHeading>
          <div className="space-y-0.5">
            {appServices.map((svc) => (
              <NavRow
                key={svc.name}
                active={isSelected(selection, { kind: "service", name: svc.name })}
                label={svc.name}
                meta={`v${svc.version}`}
                icon={Box}
                onClick={() => onSelect({ kind: "service", name: svc.name })}
              />
            ))}
          </div>
        </section>

        {infraServices.length > 0 && (
          <section>
            <SectionHeading>Infrastructure</SectionHeading>
            <div className="space-y-0.5">
              {infraServices.map((svc) => (
                <NavRow
                  key={svc.name}
                  active={isSelected(selection, { kind: "service", name: svc.name })}
                  label={svc.name}
                  meta={svc.version}
                  icon={Database}
                  onClick={() => onSelect({ kind: "service", name: svc.name })}
                />
              ))}
            </div>
          </section>
        )}

        <section>
          <SectionHeading>Environments</SectionHeading>
          <NavRow
            active={isSelected(selection, { kind: "environment", name: desired.environment })}
            label={desired.environment}
            icon={Server}
            onClick={() => onSelect({ kind: "environment", name: desired.environment })}
          />
        </section>

        <section>
          <SectionHeading>Deployment History</SectionHeading>
          <div className="space-y-0.5">
            {deployments.map((dep) => (
              <NavRow
                key={dep.id}
                active={isSelected(selection, { kind: "deployment", id: dep.id })}
                label={dep.toVersion}
                meta={dep.commitSha}
                icon={History}
                onClick={() => onSelect({ kind: "deployment", id: dep.id })}
              />
            ))}
          </div>
        </section>
      </div>

      <div className="border-t border-[var(--border-subtle)] p-3">
        <button
          type="button"
          onClick={onOpenActivity}
          className="flex w-full items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)]"
        >
          <span className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            Activity Log
          </span>
          <span className="font-[var(--font-mono)] text-[10px] text-[var(--text-muted)]">
            {activity.length} events
          </span>
        </button>
      </div>
    </nav>
  );
}

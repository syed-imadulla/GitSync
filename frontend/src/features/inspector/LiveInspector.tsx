import { useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, FileCode2 } from "lucide-react";
import { Badge, syncStatusMeta } from "../../components/common/Badge";
import type { DashboardSelection, NodeId, SystemSnapshot } from "../../types/dashboard";

interface LiveInspectorProps {
  snapshot: SystemSnapshot;
  selection: DashboardSelection;
  onOpenActivity: () => void;
}

const NODE_META: Record<NodeId, { title: string; role: string; explanation: string }> = {
  "git-repo": {
    title: "Git Repository",
    role: "Desired State",
    explanation: "What Git says should be running. Every change starts with a commit here.",
  },
  controller: {
    title: "GitOps Controller",
    role: "Coordinator",
    explanation: "Watches for new commits and checks whether your app still matches Git.",
  },
  reconciler: {
    title: "Reconciliation Engine",
    role: "Compare",
    explanation: "Compares Desired State (Git) with Actual State (running app) to find differences.",
  },
  deployer: {
    title: "Deployment Engine",
    role: "Deploy",
    explanation: "Applies approved configuration updates safely when differences are found.",
  },
  "docker-runtime": {
    title: "Docker Runtime Environment",
    role: "Actual State",
    explanation: "What is currently running. Monitored for health and unexpected drift.",
  },
};

function MetaRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]/60 py-1.5 text-xs last:border-b-0">
      <span className="text-[var(--text-muted)]">{label}</span>
      <span className={`truncate text-right text-[var(--text-primary)] ${mono ? "font-[var(--font-mono)] text-[11px]" : ""}`}>
        {value}
      </span>
    </div>
  );
}

export function LiveInspector({ snapshot, selection, onOpenActivity }: LiveInspectorProps) {
  const [showDetails, setShowDetails] = useState(false);
  const { desired, actual, diff, controller, deployments } = snapshot;
  const statusMeta = syncStatusMeta(controller.syncStatus);

  let title = "System Overview";
  let role = "GitSync";
  let explanation = controller.activeMessage;

  if (selection.kind === "node") {
    const meta = NODE_META[selection.nodeId];
    title = meta.title;
    role = meta.role;
    explanation = meta.explanation;
  } else if (selection.kind === "file") {
    title = selection.path;
    role = "Config File";
    explanation = "Declared configuration stored in Git.";
  } else if (selection.kind === "service") {
    const svc = desired.services.find((s) => s.name === selection.name);
    title = selection.name;
    role = svc?.role === "infra" ? "Infrastructure" : "App Service";
    explanation = svc ? `Runs ${svc.image} on port ${svc.port}.` : "Service details.";
  } else if (selection.kind === "environment") {
    title = selection.name;
    role = "Environment";
    explanation = `Target environment running ${desired.services.length} services.`;
  } else if (selection.kind === "deployment") {
    const dep = deployments.find((d) => d.id === selection.id);
    title = dep ? `Release v${dep.toVersion}` : selection.id;
    role = "History";
    explanation = dep?.summary ?? "Historical deployment record.";
  }

  const selectedFile =
    selection.kind === "file"
      ? desired.rawConfigFiles.find((f) => f.path === selection.path)
      : undefined;

  const appActual = actual.services.find((s) => s.role === "app");

  return (
    <aside aria-label="Live inspector" className="flex h-full flex-col bg-[var(--bg-panel)]">
      {/* Compact Header */}
      <div className="border-b border-[var(--border-subtle)] px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            {role}
          </span>
          <Badge tone={statusMeta.tone} label={statusMeta.label} compact />
        </div>
        <h2 className="mt-1.5 truncate text-base font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{explanation}</p>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {/* Default at-a-glance summary */}
        <section className="grid grid-cols-2 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)]">
          <div className="border-r border-[var(--border-subtle)] p-3">
            <div className="text-[10px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
              Desired (Git)
            </div>
            <div className="mt-1 font-[var(--font-mono)] text-lg font-semibold text-[var(--cream-highlight)]">
              v{desired.appVersion}
            </div>
          </div>
          <div className="p-3">
            <div className="text-[10px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
              Running
            </div>
            <div
              className={`mt-1 font-[var(--font-mono)] text-lg font-semibold ${
                diff.length > 0 ? "text-[var(--status-drifted)]" : "text-[var(--status-synced)]"
              }`}
            >
              v{actual.appVersion}
            </div>
          </div>
        </section>

        <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-3 py-2 text-xs">
          <span className="text-[var(--text-secondary)]">Pending differences</span>
          <span className={`font-[var(--font-mono)] font-semibold ${diff.length > 0 ? "text-[var(--status-drifted)]" : "text-[var(--status-synced)]"}`}>
            {diff.length}
          </span>
        </div>

        {/* Error banner when a deploy fails */}
        {controller.lastError && (
          <section className="rounded-[var(--radius-md)] border border-[#6e3730] bg-[#321f1c] p-3 text-xs leading-relaxed text-[var(--status-failed)]">
            {controller.lastError}
          </section>
        )}

        {/* Read-only YAML preview when a config file is explicitly selected */}
        {selectedFile && (
          <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)]">
            <div className="flex items-center gap-1.5 border-b border-[var(--border-subtle)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
              <FileCode2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span className="font-[var(--font-mono)]">{selectedFile.path}</span>
            </div>
            <pre className="max-h-56 overflow-auto p-3 font-[var(--font-mono)] text-[11px] leading-relaxed text-[var(--cream-highlight)]">
              {selectedFile.content}
            </pre>
          </section>
        )}

        {/* Progressive disclosure toggle */}
        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          aria-expanded={showDetails}
          className="flex w-full items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)]"
        >
          <span>{showDetails ? "Hide technical details" : "View technical details"}</span>
          {showDetails ? (
            <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          )}
        </button>

        {showDetails && (
          <div className="space-y-3">
            {diff.length > 0 && (
              <div className="space-y-1.5">
                {diff.map((item) => (
                  <div
                    key={`${item.service}-${item.field}`}
                    className="rounded-[var(--radius-sm)] border border-[#6e562b] bg-[#2a2318] px-3 py-2 font-[var(--font-mono)] text-[11px]"
                  >
                    <div className="text-[var(--text-secondary)]">
                      {item.service}.{item.field}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="text-[var(--status-drifted)]">{item.actual}</span>
                      <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                      <span className="text-[var(--status-synced)]">{item.desired}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-3 py-1">
              <MetaRow label="Commit" value={desired.commit.shortSha} mono />
              <MetaRow label="Branch" value={desired.branch} mono />
              <MetaRow label="Container" value={appActual ? `${appActual.containerStatus} (${appActual.health})` : "unknown"} />
              <MetaRow label="Phase" value={controller.phase} mono />
              <MetaRow label="Auto-Sync" value={controller.autoSync ? "On" : "Off"} />
              <MetaRow label="Source" value={actual.source === "simulated" ? "Simulated" : "Docker"} />
            </div>

            <button
              type="button"
              onClick={onOpenActivity}
              className="w-full text-center text-xs text-[var(--accent-primary)] hover:underline"
            >
              Open full activity history
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

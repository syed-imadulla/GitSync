import { ArrowRight, ExternalLink, FileCode2, GitCommitHorizontal } from "lucide-react";
import { Badge, syncStatusMeta } from "../../components/common/Badge";
import type { DashboardSelection, NodeId, SystemSnapshot } from "../../types/dashboard";

interface LiveInspectorProps {
  snapshot: SystemSnapshot;
  selection: DashboardSelection;
  onOpenActivity: () => void;
}

const NODE_META: Record<NodeId, { title: string; category: string; summary: string }> = {
  "git-repo": {
    title: "Git Repository",
    category: "Source of Truth",
    summary: "Authoritative repository holding declarative YAML and Compose manifests.",
  },
  controller: {
    title: "GitOps Controller",
    category: "Control Plane",
    summary: "Coordinates commit detection, state diffing, reconciliation, and health tracking.",
  },
  reconciler: {
    title: "Reconciliation Engine",
    category: "Diff Engine",
    summary: "Compares Desired State from Git against observed Actual State from runtime.",
  },
  deployer: {
    title: "Deployment Engine",
    category: "Delivery",
    summary: "Validates manifests and executes scoped Docker Compose deployments.",
  },
  "docker-runtime": {
    title: "Docker Runtime",
    category: "Environment",
    summary: "Running container stack observed for version, replica, and health drift.",
  },
};

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  return iso.slice(11, 19) + " UTC";
}

function MetaRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]/60 py-1.5 text-xs last:border-b-0">
      <span className="text-[var(--text-muted)]">{label}</span>
      <span
        className={`truncate text-right text-[var(--text-primary)] ${
          mono ? "font-[var(--font-mono)] text-[11px]" : ""
        }`}
      >
        {value}
      </span>
    </div>
  );
}

export function LiveInspector({ snapshot, selection, onOpenActivity }: LiveInspectorProps) {
  const { desired, actual, diff, controller, deployments, activity } = snapshot;
  const statusMeta = syncStatusMeta(controller.syncStatus);

  // Determine heading & contextual detail panel
  let title = "System Inspector";
  let category = "Overview";
  let summary = controller.activeMessage;

  if (selection.kind === "node") {
    const meta = NODE_META[selection.nodeId];
    title = meta.title;
    category = meta.category;
    summary = meta.summary;
  } else if (selection.kind === "file") {
    title = selection.path;
    category = "Configuration File";
    summary = "Read-only manifest preview from the configured Git source of truth.";
  } else if (selection.kind === "service") {
    const svc = desired.services.find((s) => s.name === selection.name);
    title = selection.name;
    category = svc?.role === "infra" ? "Infrastructure Service" : "Application Service";
    summary = svc ? `Image ${svc.image} exposed on port ${svc.port}.` : "Service details.";
  } else if (selection.kind === "environment") {
    title = selection.name;
    category = "Environment";
    summary = `Target deployment environment with ${desired.services.length} declared services.`;
  } else if (selection.kind === "deployment") {
    const dep = deployments.find((d) => d.id === selection.id);
    title = dep ? `Deploy ${dep.toVersion}` : selection.id;
    category = "Deployment Record";
    summary = dep?.summary ?? "Historical deployment record.";
  }

  const selectedFile =
    selection.kind === "file"
      ? desired.rawConfigFiles.find((f) => f.path === selection.path)
      : undefined;

  const selectedServiceDesired =
    selection.kind === "service"
      ? desired.services.find((s) => s.name === selection.name)
      : desired.services.find((s) => s.role === "app");

  const selectedServiceActual =
    selection.kind === "service"
      ? actual.services.find((s) => s.name === selection.name)
      : actual.services.find((s) => s.role === "app");

  const selectedDeployment =
    selection.kind === "deployment"
      ? deployments.find((d) => d.id === selection.id)
      : undefined;

  const relevantDiff =
    selection.kind === "service"
      ? diff.filter((d) => d.service === selection.name)
      : diff;

  const recentEvents = activity.slice(0, 3);

  return (
    <aside
      aria-label="Live system inspector"
      className="flex h-full flex-col bg-[var(--bg-panel)]"
    >
      {/* Header */}
      <div className="border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            {category}
          </span>
          <Badge tone={statusMeta.tone} label={statusMeta.label} compact />
        </div>
        <h2 className="mt-1.5 truncate text-base font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{summary}</p>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {/* Read-only YAML file viewer when a config file is selected */}
        {selectedFile && (
          <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)]">
            <div className="flex items-center gap-1.5 border-b border-[var(--border-subtle)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
              <FileCode2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span className="font-[var(--font-mono)]">{selectedFile.path}</span>
              <span className="ml-auto text-[10px] text-[var(--text-muted)]">read-only</span>
            </div>
            <pre className="max-h-64 overflow-auto p-3 font-[var(--font-mono)] text-[11px] leading-relaxed text-[var(--cream-highlight)]">
              {selectedFile.content}
            </pre>
          </section>
        )}

        {/* Selected deployment record */}
        {selectedDeployment && (
          <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-3">
            <MetaRow label="Record ID" value={selectedDeployment.id} mono />
            <MetaRow label="Commit" value={selectedDeployment.commitSha} mono />
            <MetaRow label="Transition" value={`${selectedDeployment.fromVersion} -> ${selectedDeployment.toVersion}`} mono />
            <MetaRow label="Status" value={selectedDeployment.status} />
            <MetaRow label="Trigger" value={selectedDeployment.trigger} />
            <MetaRow label="Duration" value={`${selectedDeployment.durationMs}ms`} mono />
            {selectedDeployment.error && (
              <div className="mt-2 rounded-[var(--radius-sm)] border border-[#6e3730] bg-[#321f1c] p-2 text-[11px] text-[var(--status-failed)]">
                {selectedDeployment.error}
              </div>
            )}
          </section>
        )}

        {/* Side-by-side Desired vs Actual (echoing OS Visualized Concurrency | Parallelism card) */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Desired vs Actual
            </h3>
            <span className="font-[var(--font-mono)] text-[10px] text-[var(--accent-secondary)]">
              preview
            </span>
          </div>
          <div className="grid grid-cols-2 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)]">
            <div className="border-r border-[var(--border-subtle)] p-3">
              <div className="text-[11px] font-semibold text-[var(--text-primary)]">Desired</div>
              <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">Git ({desired.branch})</div>
              <div className="mt-2 font-[var(--font-mono)] text-sm font-semibold text-[var(--cream-highlight)]">
                v{selectedServiceDesired?.version ?? desired.appVersion}
              </div>
              <div className="mt-1 font-[var(--font-mono)] text-[10px] text-[var(--text-secondary)]">
                replicas: {selectedServiceDesired?.replicas ?? 1}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] font-semibold text-[var(--text-primary)]">Actual</div>
              <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                {actual.source === "simulated" ? "Simulated" : "Docker"}
              </div>
              <div
                className={`mt-2 font-[var(--font-mono)] text-sm font-semibold ${
                  relevantDiff.length > 0
                    ? "text-[var(--status-drifted)]"
                    : "text-[var(--status-synced)]"
                }`}
              >
                v{selectedServiceActual?.version ?? actual.appVersion}
              </div>
              <div className="mt-1 font-[var(--font-mono)] text-[10px] text-[var(--text-secondary)]">
                replicas: {selectedServiceActual?.replicas ?? 0}
              </div>
            </div>
          </div>
        </section>

        {/* Field-level diff */}
        <section>
          <h3 className="mb-2 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            State Diff ({relevantDiff.length})
          </h3>
          {relevantDiff.length === 0 ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-3 py-2 text-xs text-[var(--status-synced)]">
              Desired and Actual match.
            </div>
          ) : (
            <div className="space-y-1.5">
              {relevantDiff.map((item) => (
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
        </section>

        {/* Metadata */}
        <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-3 py-1">
          <MetaRow label="Commit" value={desired.commit.shortSha} mono />
          <MetaRow label="Branch" value={desired.branch} mono />
          <MetaRow
            label="Container"
            value={selectedServiceActual ? `${selectedServiceActual.containerStatus} (${selectedServiceActual.health})` : "unknown"}
          />
          <MetaRow label="Last Reconcile" value={formatTime(controller.lastReconciledAt)} mono />
          <MetaRow label="Data Source" value="UI PREVIEW (static)" />
        </section>

        {/* Errors / Warnings */}
        {controller.lastError && (
          <section className="rounded-[var(--radius-md)] border border-[#6e3730] bg-[#321f1c] p-3 text-xs text-[var(--status-failed)]">
            {controller.lastError}
          </section>
        )}

        {/* Recent events preview */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Recent Events
            </h3>
            <button
              type="button"
              onClick={onOpenActivity}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline"
            >
              View all
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
          <ul className="space-y-1.5">
            {recentEvents.map((evt) => (
              <li
                key={evt.id}
                className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] px-2.5 py-2 text-[11px] leading-snug text-[var(--text-secondary)]"
              >
                <span className="mr-1.5 font-[var(--font-mono)] text-[10px] text-[var(--text-muted)]">
                  {formatTime(evt.timestamp).replace(" UTC", "")}
                </span>
                <span className="inline-flex items-center gap-1 align-middle text-[var(--accent-secondary)]">
                  <GitCommitHorizontal className="h-3 w-3" aria-hidden="true" />
                </span>{" "}
                {evt.message}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}

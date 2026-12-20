import type { KeyboardEvent } from "react";
import { motion } from "framer-motion";
import { Badge, syncStatusMeta } from "../../components/common/Badge";
import type { DashboardSelection, NodeId, SystemSnapshot } from "../../types/dashboard";
import { IsoBox, IsoSlab } from "./IsometricParts";

interface ArchitectureCanvasProps {
  snapshot: SystemSnapshot;
  selection: DashboardSelection;
  onSelectNode: (nodeId: NodeId) => void;
}

function getSelectedNode(selection: DashboardSelection): NodeId | null {
  return selection.kind === "node" ? selection.nodeId : null;
}

function handleNodeKey(e: KeyboardEvent<SVGGElement>, onActivate: () => void) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    onActivate();
  }
}

export function ArchitectureCanvas({
  snapshot,
  selection,
  onSelectNode,
}: ArchitectureCanvasProps) {
  const { desired, actual, diff, controller } = snapshot;
  const selectedNode = getSelectedNode(selection);
  const statusMeta = syncStatusMeta(controller.syncStatus);
  const hasDiff = diff.length > 0;

  return (
    <section
      aria-label="Interactive GitOps architecture"
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]"
    >
      {/* Header matching OS Visualized reference */}
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-1">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            GitSync Control Center
          </h1>
          <p className="mt-1 max-w-xl text-xs text-[var(--text-secondary)] sm:text-sm">
            One Repository. One Source of Truth. Automated Deployments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusMeta.tone} label={`${statusMeta.label} (${diff.length} diff${diff.length === 1 ? "" : "s"})`} />
          <Badge tone="neutral" label={`${desired.branch} · ${desired.commit.shortSha}`} compact />
        </div>
      </div>

      {/* Isometric SVG stage */}
      <div className="flex min-h-0 flex-1 items-center justify-start overflow-auto px-3 py-2 sm:px-4 md:justify-center">
        <motion.svg
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          viewBox="0 0 920 500"
          className="h-auto w-full min-w-[640px] max-w-[960px] select-none"
          role="img"
          aria-label="Five-node isometric GitOps architecture diagram"
        >
          <defs>
            <marker
              id="arrow-accent"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--accent-primary)" />
            </marker>
            <marker
              id="arrow-muted"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--stone-side)" />
            </marker>
            <radialGradient id="hub-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(214, 116, 74, 0.16)" />
              <stop offset="100%" stopColor="rgba(214, 116, 74, 0)" />
            </radialGradient>
          </defs>

          {/* Subtle ambient radial anchor behind central controller hub */}
          <ellipse cx="460" cy="252" rx="190" ry="110" fill="url(#hub-glow)" />

          {/* Connectors (directional GitOps loop) */}
          <g fill="none" strokeLinecap="round">
            {/* Git Repo -> Controller (Detect) */}
            <path
              d="M 278 164 L 386 220"
              stroke="var(--accent-primary)"
              strokeWidth="3"
              markerEnd="url(#arrow-accent)"
            />
            <text x="336" y="176" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="var(--font-mono)">
              detect
            </text>

            {/* Controller -> Reconciliation Engine (Compare) */}
            <path
              d="M 534 220 L 642 164"
              stroke="var(--accent-primary)"
              strokeWidth="3"
              markerEnd="url(#arrow-accent)"
            />
            <text x="582" y="176" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="var(--font-mono)">
              compare
            </text>

            {/* Controller -> Deployment Engine (Apply) */}
            <path
              d="M 386 286 L 278 342"
              stroke="var(--accent-secondary)"
              strokeWidth="2.8"
              markerEnd="url(#arrow-accent)"
            />
            <text x="348" y="330" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="var(--font-mono)">
              reconcile
            </text>

            {/* Deployment Engine -> Docker Runtime (Deploy) */}
            <path
              d="M 294 388 L 622 388"
              stroke="var(--accent-primary)"
              strokeWidth="2.8"
              markerEnd="url(#arrow-accent)"
            />
            <text x="460" y="408" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="var(--font-mono)">
              compose apply → target v{desired.appVersion}
            </text>

            {/* Docker Runtime -> Reconciliation Engine (Observe actual state) */}
            <path
              d="M 730 318 L 730 206"
              stroke="var(--stone-side)"
              strokeWidth="2"
              strokeDasharray="6 5"
              markerEnd="url(#arrow-muted)"
            />
            <text
              x="744"
              y="264"
              fill="var(--text-muted)"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              observe
            </text>
          </g>

          {/* NODE 1: Git Repository (top-left) */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Git Repository: ${desired.repository} on branch ${desired.branch}, commit ${desired.commit.shortSha}`}
            aria-pressed={selectedNode === "git-repo"}
            onClick={() => onSelectNode("git-repo")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("git-repo"))}
            className="cursor-pointer focus:outline-none"
            style={{ transition: "transform 160ms ease" }}
          >
            <IsoSlab cx={195} cy={138} rx={96} ry={48} depth={16} selected={selectedNode === "git-repo"} />
            {/* Stacked manifest cards */}
            <IsoBox cx={170} cy={126} rx={26} ry={13} height={38} topFill="#f0e6db" leftFill="var(--accent-primary)" rightFill="#9b4f31" />
            <IsoBox cx={200} cy={134} rx={26} ry={13} height={28} topFill="var(--cream-highlight)" leftFill="#c98160" rightFill="#8a543d" />
            <IsoBox cx={228} cy={142} rx={24} ry={12} height={18} topFill="var(--cream-top)" leftFill="var(--stone-side)" rightFill="var(--stone-shadow)" />
            {/* Commit dot */}
            <circle cx={195} cy={160} r="4.5" fill="var(--accent-primary)" stroke="var(--hardware-dark)" strokeWidth="1" />
            {/* Label */}
            <text x={195} y={44} textAnchor="middle" fill="var(--text-primary)" fontSize="13" fontWeight="600">
              Git Repository
            </text>
            <text x={195} y={60} textAnchor="middle" fill="var(--text-muted)" fontSize="10.5" fontFamily="var(--font-mono)">
              {desired.branch} · {desired.commit.shortSha}
            </text>
          </g>

          {/* NODE 3: Reconciliation Engine (top-right) */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Reconciliation Engine: ${diff.length} differences detected`}
            aria-pressed={selectedNode === "reconciler"}
            onClick={() => onSelectNode("reconciler")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("reconciler"))}
            className="cursor-pointer focus:outline-none"
          >
            <IsoSlab cx={725} cy={138} rx={96} ry={48} depth={16} selected={selectedNode === "reconciler"} />
            {/* Dual comparison trays: Desired vs Actual */}
            <IsoBox cx={692} cy={136} rx={24} ry={12} height={24} topFill="var(--cream-highlight)" leftFill="#7ea87b" rightFill="#4d6d4b" />
            <IsoBox cx={758} cy={136} rx={24} ry={12} height={hasDiff ? 14 : 24} topFill="var(--cream-highlight)" leftFill={hasDiff ? "var(--status-drifted)" : "#7ea87b"} rightFill={hasDiff ? "#9c722d" : "#4d6d4b"} />
            {/* Diff badge cleanly centered above slab */}
            <rect x={701} y={69} width={48} height={18} rx={9} fill={hasDiff ? "#3a2d18" : "#243123"} stroke={hasDiff ? "var(--status-drifted)" : "var(--status-synced)"} strokeWidth="1.2" />
            <text x={725} y={81.5} textAnchor="middle" fill={hasDiff ? "var(--status-drifted)" : "var(--status-synced)"} fontSize="9.5" fontWeight="600" fontFamily="var(--font-mono)">
              {diff.length} diff
            </text>
            <text x={725} y={40} textAnchor="middle" fill="var(--text-primary)" fontSize="13" fontWeight="600">
              Reconciliation Engine
            </text>
            <text x={725} y={56} textAnchor="middle" fill="var(--text-muted)" fontSize="10.5" fontFamily="var(--font-mono)">
              desired vs actual
            </text>
          </g>

          {/* NODE 2: GitOps Controller (center hub centerpiece) */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`GitOps Controller: ${statusMeta.label}, auto-sync ${controller.autoSync ? "enabled" : "disabled"}`}
            aria-pressed={selectedNode === "controller"}
            onClick={() => onSelectNode("controller")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("controller"))}
            className="cursor-pointer focus:outline-none"
          >
            <IsoSlab
              cx={460}
              cy={256}
              rx={116}
              ry={58}
              depth={22}
              selected={selectedNode === "controller"}
              topFill="#e2d4c5"
            />
            {/* Inner core pedestal */}
            <IsoBox cx={460} cy={250} rx={58} ry={29} height={22} topFill="var(--cream-top)" leftFill="var(--accent-primary)" rightFill="#9b4f31" />
            <IsoBox cx={460} cy={228} rx={48} ry={24} height={24} topFill="#f2e9df" leftFill="#c98160" rightFill="#8a543d" />
            {/* Hub emblem text on top face */}
            <text
              x={460}
              y={209}
              textAnchor="middle"
              fill="var(--hardware-dark)"
              fontSize="13"
              fontWeight="700"
              letterSpacing="0.5"
            >
              SYNC
            </text>
            <circle cx={460} cy={276} r="4.5" fill={hasDiff ? "var(--status-drifted)" : "var(--status-synced)"} stroke="var(--hardware-dark)" strokeWidth="1" />
            <text x={460} y={346} textAnchor="middle" fill="var(--text-primary)" fontSize="14" fontWeight="600">
              GitOps Controller
            </text>
            <text x={460} y={362} textAnchor="middle" fill="var(--text-muted)" fontSize="10.5" fontFamily="var(--font-mono)">
              phase: {controller.phase} · preview
            </text>
          </g>

          {/* NODE 4: Deployment Engine (bottom-left) */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Deployment Engine: target version ${desired.appVersion}`}
            aria-pressed={selectedNode === "deployer"}
            onClick={() => onSelectNode("deployer")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("deployer"))}
            className="cursor-pointer focus:outline-none"
          >
            <IsoSlab cx={195} cy={380} rx={96} ry={48} depth={16} selected={selectedNode === "deployer"} />
            {/* Emitter pipeline blocks */}
            <IsoBox cx={175} cy={372} rx={26} ry={13} height={26} topFill="var(--cream-highlight)" leftFill="var(--hardware-dark)" rightFill="#1e1b19" />
            <IsoBox cx={220} cy={382} rx={20} ry={10} height={18} topFill="#f0e6db" leftFill="var(--accent-primary)" rightFill="#9b4f31" />
            <text x={195} y={456} textAnchor="middle" fill="var(--text-primary)" fontSize="13" fontWeight="600">
              Deployment Engine
            </text>
            <text x={195} y={472} textAnchor="middle" fill="var(--text-muted)" fontSize="10.5" fontFamily="var(--font-mono)">
              compose · v{desired.appVersion}
            </text>
          </g>

          {/* NODE 5: Docker Runtime Environment (bottom-right) */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Docker Runtime Environment: ${actual.services.length} services, running version ${actual.appVersion}`}
            aria-pressed={selectedNode === "docker-runtime"}
            onClick={() => onSelectNode("docker-runtime")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("docker-runtime"))}
            className="cursor-pointer focus:outline-none"
          >
            <IsoSlab cx={725} cy={380} rx={96} ry={48} depth={16} selected={selectedNode === "docker-runtime"} />
            {/* Container rack */}
            <IsoBox cx={692} cy={378} rx={24} ry={12} height={32} topFill="var(--cream-highlight)" leftFill="#5a7658" rightFill="#3e533c" />
            <IsoBox cx={732} cy={368} rx={24} ry={12} height={26} topFill="#f0e6db" leftFill="var(--accent-secondary)" rightFill="#8a543d" />
            <IsoBox cx={756} cy={384} rx={20} ry={10} height={18} topFill="var(--cream-top)" leftFill="var(--stone-side)" rightFill="var(--stone-shadow)" />
            {/* Health indicator dots */}
            <circle cx={692} cy={338} r="4" fill="var(--status-synced)" stroke="var(--hardware-dark)" strokeWidth="1" />
            <circle cx={756} cy={358} r="4" fill={hasDiff ? "var(--status-drifted)" : "var(--status-synced)"} stroke="var(--hardware-dark)" strokeWidth="1" />
            <text x={725} y={456} textAnchor="middle" fill="var(--text-primary)" fontSize="13" fontWeight="600">
              Docker Runtime
            </text>
            <text x={725} y={472} textAnchor="middle" fill="var(--text-muted)" fontSize="10.5" fontFamily="var(--font-mono)">
              actual v{actual.appVersion} · {actual.services.length} svc
            </text>
          </g>
        </motion.svg>
      </div>

      {/* Concise helper footer strip inside center canvas */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]/60 px-5 py-2 text-[11px] text-[var(--text-muted)]">
        <span>Click or focus any node to inspect state details.</span>
        <span className="font-[var(--font-mono)]">
          Source: UI preview fixture · Live SSE engine arrives in Phase 3
        </span>
      </div>
    </section>
  );
}

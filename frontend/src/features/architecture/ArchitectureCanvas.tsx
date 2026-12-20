import type { KeyboardEvent } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { DashboardSelection, NodeId, SystemSnapshot } from "../../types/dashboard";
import { IsoBox, IsoSlab } from "./IsometricParts";

interface ArchitectureCanvasProps {
  snapshot: SystemSnapshot;
  selection: DashboardSelection;
  onSelectNode: (nodeId: NodeId) => void;
  onOpenActivity: () => void;
  onHeal?: () => void;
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

export function getStatusHeadline(snapshot: SystemSnapshot): {
  title: string;
  subtitle: string;
  toneClass: string;
} {
  const { controller, desired, actual, diff } = snapshot;
  if (controller.phase === "failed" || controller.syncStatus === "failed") {
    return {
      title: "The update could not be completed.",
      subtitle: `Your previous running version (v${actual.appVersion}) is still safe and ready to roll back.`,
      toneClass: "text-[var(--status-failed)]",
    };
  }
  if (controller.phase === "drifted" || controller.syncStatus === "drifted") {
    return {
      title: "Your application has changed unexpectedly.",
      subtitle: "GitSync found a difference from Git and can restore the expected setup.",
      toneClass: "text-[var(--status-drifted)]",
    };
  }
  if (controller.isBusy || controller.syncStatus === "syncing") {
    return {
      title: "Updating your application...",
      subtitle: controller.activeMessage,
      toneClass: "text-[var(--accent-primary)]",
    };
  }
  if (diff.length > 0 || controller.syncStatus === "out_of_sync") {
    return {
      title: "Your application needs an update.",
      subtitle: `Git has v${desired.appVersion}, while your running app is still on v${actual.appVersion}.`,
      toneClass: "text-[var(--status-drifted)]",
    };
  }
  return {
    title: "Everything is running smoothly.",
    subtitle: "Your running application matches the configuration stored in Git.",
    toneClass: "text-[var(--status-synced)]",
  };
}

export function ArchitectureCanvas({
  snapshot,
  selection,
  onSelectNode,
  onOpenActivity,
  onHeal,
}: ArchitectureCanvasProps) {
  const { desired, actual, diff, controller, activity } = snapshot;
  const selectedNode = getSelectedNode(selection);
  const headline = getStatusHeadline(snapshot);
  const phase = controller.phase;
  const latestEvent = activity[0];

  const isDetecting = phase === "detecting";
  const isDiffing = phase === "diffing" || phase === "reconciling";
  const isDeploying = phase === "deploying" || phase === "healing" || phase === "rolling_back";
  const isDrifted = phase === "drifted" || controller.syncStatus === "drifted";
  const isFailed = phase === "failed" || controller.syncStatus === "failed";
  const isSynced = controller.syncStatus === "synced" && !controller.isBusy;

  const detectColor = isDetecting ? "var(--accent-primary)" : isSynced ? "#5d7a5b" : "var(--accent-secondary)";
  const compareColor = isDiffing || isDrifted ? "var(--status-drifted)" : isSynced ? "#5d7a5b" : "var(--accent-secondary)";
  const deployColor = isFailed
    ? "var(--status-failed)"
    : isDeploying
      ? "var(--accent-primary)"
      : isSynced
        ? "#5d7a5b"
        : "var(--stone-side)";

  const pulseClass = isDetecting || isDiffing || isDeploying ? "animate-pulse" : "";

  return (
    <section
      aria-label="Interactive GitOps architecture"
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]"
    >
      {/* Calm, plain-language hero status */}
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-1">
        <div className="min-w-0">
          <h1 className={`text-xl font-semibold tracking-tight sm:text-2xl ${headline.toneClass}`}>
            {headline.title}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
            {headline.subtitle}
          </p>
        </div>
        {isDrifted && !controller.autoSync && !controller.isBusy && onHeal && (
          <button
            type="button"
            onClick={onHeal}
            className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[#1a1816] hover:opacity-90"
          >
            Restore expected configuration
          </button>
        )}
      </div>

      {/* Isometric SVG stage */}
      <div className="flex min-h-0 flex-1 items-center justify-start overflow-auto px-3 py-2 sm:px-4 md:justify-center">
        <motion.svg
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          viewBox="0 0 920 490"
          className="h-auto w-full min-w-[640px] max-w-[920px] select-none"
          role="img"
          aria-label="Five-node isometric GitOps flow: Git, Controller, Compare, Deploy, Running App"
        >
          <defs>
            <marker
              id="arrow-active"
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
              <stop offset="0%" stopColor={isFailed ? "rgba(201,88,74,0.18)" : isDrifted ? "rgba(216,162,74,0.18)" : "rgba(214,116,74,0.15)"} />
              <stop offset="100%" stopColor="rgba(214,116,74,0)" />
            </radialGradient>
          </defs>

          <ellipse cx="460" cy="246" rx="195" ry="110" fill="url(#hub-glow)" />

          {/* Connectors driven by backend controller phase */}
          <g fill="none" strokeLinecap="round">
            <path
              d="M 278 160 L 386 216"
              stroke={detectColor}
              strokeWidth={isDetecting ? "4" : "2.6"}
              className={isDetecting ? pulseClass : ""}
              markerEnd="url(#arrow-active)"
            />
            <path
              d="M 534 216 L 642 160"
              stroke={compareColor}
              strokeWidth={isDiffing || isDrifted ? "4" : "2.6"}
              className={isDiffing ? pulseClass : ""}
              markerEnd="url(#arrow-active)"
            />
            <path
              d="M 386 280 L 278 336"
              stroke={deployColor}
              strokeWidth={isDeploying || isFailed ? "4" : "2.6"}
              className={isDeploying ? pulseClass : ""}
              markerEnd="url(#arrow-active)"
            />
            <path
              d="M 294 382 L 622 382"
              stroke={deployColor}
              strokeWidth={isDeploying || isFailed ? "4" : "2.6"}
              strokeDasharray={phase === "rolling_back" ? "8 5" : undefined}
              className={isDeploying ? pulseClass : ""}
              markerEnd="url(#arrow-active)"
            />
            <path
              d="M 730 314 L 730 202"
              stroke={isDrifted ? "var(--status-drifted)" : "var(--stone-side)"}
              strokeWidth="2"
              strokeDasharray="6 5"
              markerEnd="url(#arrow-muted)"
            />
          </g>

          {/* 1. Git */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Git (${desired.repository}, commit ${desired.commit.shortSha})`}
            aria-pressed={selectedNode === "git-repo"}
            onClick={() => onSelectNode("git-repo")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("git-repo"))}
            className="cursor-pointer focus:outline-none"
          >
            <IsoSlab cx={195} cy={136} rx={94} ry={46} depth={16} selected={selectedNode === "git-repo" || isDetecting} />
            <IsoBox cx={170} cy={124} rx={26} ry={13} height={38} topFill="#f0e6db" leftFill="var(--accent-primary)" rightFill="#9b4f31" />
            <IsoBox cx={200} cy={132} rx={26} ry={13} height={28} topFill="var(--cream-highlight)" leftFill="#c98160" rightFill="#8a543d" />
            <IsoBox cx={228} cy={140} rx={24} ry={12} height={18} topFill="var(--cream-top)" leftFill="var(--stone-side)" rightFill="var(--stone-shadow)" />
            <text x={195} y={48} textAnchor="middle" fill="var(--text-primary)" fontSize="14" fontWeight="600">
              Git
            </text>
          </g>

          {/* 3. Compare */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Compare (${diff.length} differences)`}
            aria-pressed={selectedNode === "reconciler"}
            onClick={() => onSelectNode("reconciler")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("reconciler"))}
            className="cursor-pointer focus:outline-none"
          >
            <IsoSlab cx={725} cy={136} rx={94} ry={46} depth={16} selected={selectedNode === "reconciler" || isDiffing} />
            <IsoBox cx={692} cy={134} rx={24} ry={12} height={24} topFill="var(--cream-highlight)" leftFill="#7ea87b" rightFill="#4d6d4b" />
            <IsoBox
              cx={758}
              cy={134}
              rx={24}
              ry={12}
              height={diff.length > 0 ? 14 : 24}
              topFill="var(--cream-highlight)"
              leftFill={diff.length > 0 ? "var(--status-drifted)" : "#7ea87b"}
              rightFill={diff.length > 0 ? "#9c722d" : "#4d6d4b"}
            />
            {diff.length > 0 && (
              <>
                <rect x={701} y={64} width={48} height={18} rx={9} fill="#3a2d18" stroke="var(--status-drifted)" strokeWidth="1.2" />
                <text x={725} y={76.5} textAnchor="middle" fill="var(--status-drifted)" fontSize="9.5" fontWeight="600" fontFamily="var(--font-mono)">
                  {diff.length} diff
                </text>
              </>
            )}
            <text x={725} y={48} textAnchor="middle" fill="var(--text-primary)" fontSize="14" fontWeight="600">
              Compare
            </text>
          </g>

          {/* 2. Controller (Center Hub) */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Controller (phase ${phase})`}
            aria-pressed={selectedNode === "controller"}
            onClick={() => onSelectNode("controller")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("controller"))}
            className="cursor-pointer focus:outline-none"
          >
            <IsoSlab
              cx={460}
              cy={250}
              rx={116}
              ry={58}
              depth={22}
              selected={selectedNode === "controller"}
              topFill="#e2d4c5"
            />
            <IsoBox cx={460} cy={244} rx={58} ry={29} height={22} topFill="var(--cream-top)" leftFill="var(--accent-primary)" rightFill="#9b4f31" />
            <IsoBox cx={460} cy={222} rx={48} ry={24} height={24} topFill="#f2e9df" leftFill={isFailed ? "var(--status-failed)" : "#c98160"} rightFill={isFailed ? "#7a3228" : "#8a543d"} />
            <text x={460} y={203} textAnchor="middle" fill="var(--hardware-dark)" fontSize="13" fontWeight="700" letterSpacing="0.5">
              SYNC
            </text>
            <circle
              cx={460}
              cy={270}
              r="5"
              fill={
                isFailed
                  ? "var(--status-failed)"
                  : isDrifted || diff.length > 0
                    ? "var(--status-drifted)"
                    : "var(--status-synced)"
              }
              stroke="var(--hardware-dark)"
              strokeWidth="1"
            />
            <text x={460} y={342} textAnchor="middle" fill="var(--text-primary)" fontSize="14.5" fontWeight="600">
              Controller
            </text>
          </g>

          {/* 4. Deploy */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Deploy (target version ${desired.appVersion})`}
            aria-pressed={selectedNode === "deployer"}
            onClick={() => onSelectNode("deployer")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("deployer"))}
            className="cursor-pointer focus:outline-none"
          >
            <IsoSlab cx={195} cy={374} rx={94} ry={46} depth={16} selected={selectedNode === "deployer" || isDeploying || isFailed} />
            <IsoBox cx={175} cy={366} rx={26} ry={13} height={26} topFill="var(--cream-highlight)" leftFill="var(--hardware-dark)" rightFill="#1e1b19" />
            <IsoBox cx={220} cy={376} rx={20} ry={10} height={18} topFill="#f0e6db" leftFill={isFailed ? "var(--status-failed)" : "var(--accent-primary)"} rightFill={isFailed ? "#7a3228" : "#9b4f31"} />
            <text x={195} y={450} textAnchor="middle" fill="var(--text-primary)" fontSize="14" fontWeight="600">
              Deploy
            </text>
          </g>

          {/* 5. Running App */}
          <g
            role="button"
            tabIndex={0}
            aria-label={`Running App (version ${actual.appVersion})`}
            aria-pressed={selectedNode === "docker-runtime"}
            onClick={() => onSelectNode("docker-runtime")}
            onKeyDown={(e) => handleNodeKey(e, () => onSelectNode("docker-runtime"))}
            className="cursor-pointer focus:outline-none"
          >
            <IsoSlab cx={725} cy={374} rx={94} ry={46} depth={16} selected={selectedNode === "docker-runtime" || isDrifted} />
            <IsoBox cx={692} cy={372} rx={24} ry={12} height={32} topFill="var(--cream-highlight)" leftFill="#5a7658" rightFill="#3e533c" />
            <IsoBox cx={732} cy={362} rx={24} ry={12} height={26} topFill="#f0e6db" leftFill={isDrifted ? "var(--status-drifted)" : "var(--accent-secondary)"} rightFill={isDrifted ? "#9c722d" : "#8a543d"} />
            <IsoBox cx={756} cy={378} rx={20} ry={10} height={18} topFill="var(--cream-top)" leftFill="var(--stone-side)" rightFill="var(--stone-shadow)" />
            <circle cx={692} cy={332} r="4.5" fill={isDrifted ? "var(--status-drifted)" : "var(--status-synced)"} stroke="var(--hardware-dark)" strokeWidth="1" />
            <text x={725} y={450} textAnchor="middle" fill="var(--text-primary)" fontSize="14" fontWeight="600">
              Running App
            </text>
          </g>
        </motion.svg>
      </div>

      {/* Compact single-line latest event summary */}
      <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-5 py-2.5 text-xs">
        <span className="truncate text-[var(--text-secondary)]">
          <span className="mr-2 font-[var(--font-mono)] text-[10px] text-[var(--text-muted)]">
            {latestEvent ? latestEvent.timestamp.slice(11, 19) : "—"}
          </span>
          {latestEvent?.message ?? "No activity yet."}
        </span>
        <button
          type="button"
          onClick={onOpenActivity}
          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
        >
          Activity History
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

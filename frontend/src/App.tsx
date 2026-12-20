import { useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Drawer } from "./components/common/Drawer";
import { ActivityDrawer } from "./features/activity/ActivityDrawer";
import { ArchitectureCanvas } from "./features/architecture/ArchitectureCanvas";
import { SystemExplorer } from "./features/explorer/SystemExplorer";
import { LiveInspector } from "./features/inspector/LiveInspector";
import { SettingsDrawer } from "./features/settings/SettingsDrawer";
import { ConfigDraftDrawer } from "./features/simulator/ConfigDraftDrawer";
import { SimulatorBar } from "./features/simulator/SimulatorBar";
import { TopBar } from "./features/topbar/TopBar";
import { useDashboardState } from "./hooks/useDashboardState";
import { fetchHealth } from "./services/api";
import { createPreviewSnapshotProvider } from "./services/snapshotProvider";
import type { HealthResponse } from "./types/api";

export function App() {
  const provider = useMemo(() => createPreviewSnapshotProvider(), []);
  const snapshot = useMemo(() => provider.getSnapshot(), [provider]);
  const {
    selection,
    setSelection,
    activityFilter,
    setActivityFilter,
    drawers,
    openDrawer,
    closeDrawer,
  } = useDashboardState();

  const [backendHealth, setBackendHealth] = useState<HealthResponse | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((data) => {
        setBackendHealth(data);
        setBackendError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setBackendHealth(null);
        setBackendError(err instanceof Error ? err.message : "Backend unavailable");
      });
    return () => controller.abort();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <TopBar
          snapshot={snapshot}
          onSelectRepo={() => setSelection({ kind: "node", nodeId: "git-repo" })}
          onOpenActivity={() => openDrawer("activity")}
          onOpenSettings={() => openDrawer("settings")}
          onOpenExplorer={() => openDrawer("explorer")}
          onOpenInspector={() => openDrawer("inspector")}
        />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Desktop Left Explorer */}
          <div className="hidden w-[240px] shrink-0 border-r border-[var(--border-subtle)] lg:block">
            <SystemExplorer
              snapshot={snapshot}
              selection={selection}
              onSelect={setSelection}
              onOpenActivity={() => openDrawer("activity")}
            />
          </div>

          {/* Center Isometric Architecture */}
          <ArchitectureCanvas
            snapshot={snapshot}
            selection={selection}
            onSelectNode={(nodeId) => setSelection({ kind: "node", nodeId })}
          />

          {/* Desktop Right Inspector */}
          <div className="hidden w-[320px] shrink-0 border-l border-[var(--border-subtle)] xl:block">
            <LiveInspector
              snapshot={snapshot}
              selection={selection}
              onOpenActivity={() => openDrawer("activity")}
            />
          </div>
        </div>

        <SimulatorBar
          snapshot={snapshot}
          onOpenConfigDraft={() => openDrawer("configDraft")}
        />

        {/* Responsive Mobile/Tablet Drawers */}
        <Drawer
          open={drawers.explorer}
          onClose={() => closeDrawer("explorer")}
          title="System Explorer"
          side="left"
        >
          <SystemExplorer
            snapshot={snapshot}
            selection={selection}
            onSelect={setSelection}
            onOpenActivity={() => {
              closeDrawer("explorer");
              openDrawer("activity");
            }}
          />
        </Drawer>

        <Drawer
          open={drawers.inspector}
          onClose={() => closeDrawer("inspector")}
          title="Live Inspector"
          side="right"
        >
          <LiveInspector
            snapshot={snapshot}
            selection={selection}
            onOpenActivity={() => {
              closeDrawer("inspector");
              openDrawer("activity");
            }}
          />
        </Drawer>

        {/* Feature Drawers */}
        <ActivityDrawer
          open={drawers.activity}
          onClose={() => closeDrawer("activity")}
          snapshot={snapshot}
          filter={activityFilter}
          onFilterChange={setActivityFilter}
        />

        <SettingsDrawer
          open={drawers.settings}
          onClose={() => closeDrawer("settings")}
          snapshot={snapshot}
          backendHealth={backendHealth}
          backendError={backendError}
        />

        <ConfigDraftDrawer
          open={drawers.configDraft}
          onClose={() => closeDrawer("configDraft")}
          snapshot={snapshot}
        />
      </div>
    </MotionConfig>
  );
}

export default App;

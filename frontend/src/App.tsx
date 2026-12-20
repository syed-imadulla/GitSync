import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { MotionConfig } from "framer-motion";
import { Drawer } from "./components/common/Drawer";
import { ActivityDrawer } from "./features/activity/ActivityDrawer";
import { ArchitectureCanvas } from "./features/architecture/ArchitectureCanvas";
import { DemoToolsDrawer } from "./features/demo/DemoToolsDrawer";
import { SystemExplorer } from "./features/explorer/SystemExplorer";
import { LiveInspector } from "./features/inspector/LiveInspector";
import { SettingsDrawer } from "./features/settings/SettingsDrawer";
import { SimulatorBar } from "./features/simulator/SimulatorBar";
import { TopBar } from "./features/topbar/TopBar";
import { useDashboardState } from "./hooks/useDashboardState";
import { useGitSyncLive } from "./hooks/useGitSyncLive";
import { gitSyncApi } from "./services/api";

export function App() {
  const { snapshot, connection, errorMessage, actionError, clearActionError, retry, runAction } =
    useGitSyncLive();
  const {
    selection,
    setSelection,
    activityFilter,
    setActivityFilter,
    drawers,
    openDrawer,
    closeDrawer,
  } = useDashboardState();

  // Honest offline/error state — NEVER fall back silently to preview data.
  if (!snapshot) {
    return (
      <MotionConfig reducedMotion="user">
        <main className="flex min-h-full items-center justify-center bg-[var(--bg-canvas)] p-6">
          <section className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 text-center shadow-[var(--shadow-panel)]">
            {connection === "connecting" ? (
              <>
                <RefreshCw
                  className="mx-auto mb-3 h-6 w-6 animate-spin text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <h1 className="text-base font-semibold text-[var(--text-primary)]">
                  Connecting to GitSync...
                </h1>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Loading live state from the backend.
                </p>
              </>
            ) : (
              <>
                <AlertCircle
                  className="mx-auto mb-3 h-7 w-7 text-[var(--status-failed)]"
                  aria-hidden="true"
                />
                <h1 className="text-base font-semibold text-[var(--text-primary)]">
                  Unable to connect to GitSync.
                </h1>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Start the backend or retry your connection.
                </p>
                {errorMessage && (
                  <p className="mt-2 rounded-[var(--radius-sm)] bg-[var(--bg-panel-inset)] px-3 py-1.5 font-[var(--font-mono)] text-[11px] text-[var(--text-muted)]">
                    {errorMessage}
                  </p>
                )}
                <button
                  type="button"
                  onClick={retry}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-[#1a1816] hover:opacity-90"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              </>
            )}
          </section>
        </main>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <TopBar
          snapshot={snapshot}
          onSelectRepo={() => setSelection({ kind: "node", nodeId: "git-repo" })}
          onSyncNow={() => void runAction(() => gitSyncApi.reconcile())}
          onOpenActivity={() => openDrawer("activity")}
          onOpenSettings={() => openDrawer("settings")}
          onOpenExplorer={() => openDrawer("explorer")}
          onOpenInspector={() => openDrawer("inspector")}
        />

        {(actionError || connection === "error") && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-b border-[#6e3730] bg-[#321f1c] px-4 py-2 text-xs text-[var(--status-failed)]"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {actionError ?? errorMessage}
            </span>
            {actionError && (
              <button
                type="button"
                onClick={clearActionError}
                className="text-[11px] underline"
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="hidden w-[228px] shrink-0 border-r border-[var(--border-subtle)] lg:block">
            <SystemExplorer
              snapshot={snapshot}
              selection={selection}
              onSelect={setSelection}
              onOpenActivity={() => openDrawer("activity")}
            />
          </div>

          <ArchitectureCanvas
            snapshot={snapshot}
            selection={selection}
            onSelectNode={(nodeId) => setSelection({ kind: "node", nodeId })}
            onOpenActivity={() => openDrawer("activity")}
            onHeal={() => void runAction(() => gitSyncApi.heal())}
          />

          <div className="hidden w-[290px] shrink-0 border-l border-[var(--border-subtle)] xl:block">
            <LiveInspector
              snapshot={snapshot}
              selection={selection}
              onOpenActivity={() => openDrawer("activity")}
            />
          </div>
        </div>

        <SimulatorBar
          snapshot={snapshot}
          onCommit={(version) => void runAction(() => gitSyncApi.commit({ version }))}
          onPollGit={() => void runAction(() => gitSyncApi.pollGit())}
          onSync={() => void runAction(() => gitSyncApi.reconcile())}
          onOpenDemoTools={() => openDrawer("demoTools")}
        />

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

        <ActivityDrawer
          open={drawers.activity}
          onClose={() => closeDrawer("activity")}
          snapshot={snapshot}
          filter={activityFilter}
          onFilterChange={setActivityFilter}
        />

        <DemoToolsDrawer
          open={drawers.demoTools}
          onClose={() => closeDrawer("demoTools")}
          snapshot={snapshot}
          onInjectDrift={(field, value) => void runAction(() => gitSyncApi.drift(field, value))}
          onHeal={() => void runAction(() => gitSyncApi.heal())}
          onToggleFailNext={(next) =>
            void runAction(() => gitSyncApi.updateSettings({ simulateNextFailure: next }))
          }
          onToggleAutoSync={(next) =>
            void runAction(() => gitSyncApi.updateSettings({ autoSync: next }))
          }
          onRollback={() => void runAction(() => gitSyncApi.rollback())}
          onReset={() => void runAction(() => gitSyncApi.reset())}
        />

        <SettingsDrawer
          open={drawers.settings}
          onClose={() => closeDrawer("settings")}
          snapshot={snapshot}
          backendHealth={{
            status: "ok",
            mode: snapshot.controller.mode,
            dockerConnected: snapshot.system.dockerConnected,
            gitConnected: snapshot.system.gitConnected,
            uptimeSec: 0,
          }}
          backendError={connection === "error" ? errorMessage : null}
          onSetMode={(mode) => void runAction(() => gitSyncApi.setMode(mode))}
          onUnpinGit={() => void runAction(() => gitSyncApi.unpinGit())}
        />

        {connection === "live" && (
          <span className="sr-only">
            <CheckCircle2 className="h-3 w-3" /> Live SSE connected
          </span>
        )}
      </div>
    </MotionConfig>
  );
}

export default App;

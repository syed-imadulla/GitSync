import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import { ActivityDrawer } from "./features/activity/ActivityDrawer";
import { ArchitectureCanvas, getStatusHeadline } from "./features/architecture/ArchitectureCanvas";
import { DemoToolsDrawer } from "./features/demo/DemoToolsDrawer";
import { LiveInspector } from "./features/inspector/LiveInspector";
import { PREVIEW_SNAPSHOT } from "./mocks/previewSnapshot";

describe("Phase 3 live dashboard UI & simplified UX", () => {
  it("shows connecting state on initial render with zero preview fallback", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("Connecting to GitSync");
    expect(html).not.toContain("UI PREVIEW");
  });

  it("produces plain-language status headlines for every key state", () => {
    expect(getStatusHeadline(PREVIEW_SNAPSHOT).title).toBe("Your application needs an update.");

    const syncedSnap = {
      ...PREVIEW_SNAPSHOT,
      diff: [],
      controller: { ...PREVIEW_SNAPSHOT.controller, phase: "synced" as const, syncStatus: "synced" as const },
    };
    expect(getStatusHeadline(syncedSnap).title).toBe("Everything is running smoothly.");

    const driftedSnap = {
      ...PREVIEW_SNAPSHOT,
      controller: { ...PREVIEW_SNAPSHOT.controller, phase: "drifted" as const, syncStatus: "drifted" as const },
    };
    expect(getStatusHeadline(driftedSnap).title).toBe("Your application has changed unexpectedly.");

    const failedSnap = {
      ...PREVIEW_SNAPSHOT,
      controller: { ...PREVIEW_SNAPSHOT.controller, phase: "failed" as const, syncStatus: "failed" as const },
    };
    expect(getStatusHeadline(failedSnap).title).toBe("The update could not be completed.");
  });

  it("renders simplified 5-node architecture labels and latest event summary", () => {
    const html = renderToStaticMarkup(
      <ArchitectureCanvas
        snapshot={PREVIEW_SNAPSHOT}
        selection={{ kind: "node", nodeId: "controller" }}
        onSelectNode={() => {}}
        onOpenActivity={() => {}}
      />
    );
    expect(html).toContain(">Git<");
    expect(html).toContain(">Controller<");
    expect(html).toContain(">Compare<");
    expect(html).toContain(">Deploy<");
    expect(html).toContain(">Running App<");
    expect(html).toContain("Activity History");
  });

  it("renders progressive-disclosure inspector and config file preview", () => {
    const defaultHtml = renderToStaticMarkup(
      <LiveInspector
        snapshot={PREVIEW_SNAPSHOT}
        selection={{ kind: "node", nodeId: "git-repo" }}
        onOpenActivity={() => {}}
      />
    );
    expect(defaultHtml).toContain("Git Repository");
    expect(defaultHtml).toContain("Desired (Git)");
    expect(defaultHtml).toContain("Running");
    expect(defaultHtml).toContain("View technical details");

    const fileHtml = renderToStaticMarkup(
      <LiveInspector
        snapshot={PREVIEW_SNAPSHOT}
        selection={{ kind: "file", path: "gitsync.yaml" }}
        onOpenActivity={() => {}}
      />
    );
    expect(fileHtml).toContain("gitsync.yaml");
    expect(fileHtml).toContain("apiVersion: gitsync/v1");
  });

  it("filters activity events and exposes advanced actions inside Demo Tools", () => {
    const gitHtml = renderToStaticMarkup(
      <ActivityDrawer
        open
        onClose={() => {}}
        snapshot={PREVIEW_SNAPSHOT}
        filter="git"
        onFilterChange={() => {}}
      />
    );
    expect(gitHtml).toContain("a4f8c21");
    expect(gitHtml).not.toContain("readiness probe timed out");

    const demoHtml = renderToStaticMarkup(
      <DemoToolsDrawer
        open
        onClose={() => {}}
        snapshot={PREVIEW_SNAPSHOT}
        onInjectDrift={() => {}}
        onHeal={() => {}}
        onToggleFailNext={() => {}}
        onToggleAutoSync={() => {}}
        onRollback={() => {}}
        onReset={() => {}}
      />
    );
    expect(demoHtml).toContain("Stop Running Container");
    expect(demoHtml).toContain("Self-Heal");
    expect(demoHtml).toContain("Simulate Next Failure");
    expect(demoHtml).toContain("Rollback to Previous Commit");
    expect(demoHtml).toContain("Reset Demo");
  });
});

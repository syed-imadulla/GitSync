import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import { ActivityDrawer } from "./features/activity/ActivityDrawer";
import { LiveInspector } from "./features/inspector/LiveInspector";
import { PREVIEW_SNAPSHOT } from "./mocks/previewSnapshot";
import { createPreviewSnapshotProvider } from "./services/snapshotProvider";

describe("Phase 2 GitSync dashboard UI", () => {
  it("renders all primary control-center regions from one preview snapshot", () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain("GitSync");
    expect(html).toContain("UI PREVIEW");
    expect(html).toContain("System Explorer");
    expect(html).toContain("Git Repository");
    expect(html).toContain("GitOps Controller");
    expect(html).toContain("Reconciliation Engine");
    expect(html).toContain("Deployment Engine");
    expect(html).toContain("Docker Runtime");
    expect(html).toContain("Desired vs Actual");
    expect(html).toContain("Simulator Preview");
  });

  it("renders node-specific and file-specific inspector views", () => {
    const nodeHtml = renderToStaticMarkup(
      <LiveInspector
        snapshot={PREVIEW_SNAPSHOT}
        selection={{ kind: "node", nodeId: "git-repo" }}
        onOpenActivity={() => {}}
      />
    );
    expect(nodeHtml).toContain("Git Repository");
    expect(nodeHtml).toContain("Source of Truth");

    const fileHtml = renderToStaticMarkup(
      <LiveInspector
        snapshot={PREVIEW_SNAPSHOT}
        selection={{ kind: "file", path: "gitsync.yaml" }}
        onOpenActivity={() => {}}
      />
    );
    expect(fileHtml).toContain("gitsync.yaml");
    expect(fileHtml).toContain("read-only");
    expect(fileHtml).toContain("apiVersion: gitsync/v1");
  });

  it("filters activity events accurately by category", () => {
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

    const errorHtml = renderToStaticMarkup(
      <ActivityDrawer
        open
        onClose={() => {}}
        snapshot={PREVIEW_SNAPSHOT}
        filter="error"
        onFilterChange={() => {}}
      />
    );
    expect(errorHtml).toContain("readiness probe timed out");
    expect(errorHtml).not.toContain("Commit a4f8c21 staged");
  });

  it("snapshot provider exposes preview flag honestly", () => {
    const snapshot = createPreviewSnapshotProvider().getSnapshot();
    expect(snapshot.isPreview).toBe(true);
    expect(snapshot.system.gitConnected).toBe(false);
    expect(snapshot.system.dockerConnected).toBe(false);
    expect(snapshot.diff.length).toBeGreaterThan(0);
  });
});

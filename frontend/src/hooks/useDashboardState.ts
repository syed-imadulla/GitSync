import { useCallback, useState } from "react";
import type { ActivityFilter, DashboardSelection } from "../types/dashboard";

export type DrawerKey = "activity" | "settings" | "configDraft" | "explorer" | "inspector";

export function useDashboardState() {
  const [selection, setSelection] = useState<DashboardSelection>({
    kind: "node",
    nodeId: "controller",
  });
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");
  const [drawers, setDrawers] = useState<Record<DrawerKey, boolean>>({
    activity: false,
    settings: false,
    configDraft: false,
    explorer: false,
    inspector: false,
  });

  const openDrawer = useCallback((key: DrawerKey) => {
    setDrawers((prev) => ({ ...prev, [key]: true }));
  }, []);

  const closeDrawer = useCallback((key: DrawerKey) => {
    setDrawers((prev) => ({ ...prev, [key]: false }));
  }, []);

  const toggleDrawer = useCallback((key: DrawerKey) => {
    setDrawers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const selectResource = useCallback((next: DashboardSelection) => {
    setSelection(next);
    setDrawers((prev) => ({ ...prev, explorer: false }));
  }, []);

  return {
    selection,
    setSelection: selectResource,
    activityFilter,
    setActivityFilter,
    drawers,
    openDrawer,
    closeDrawer,
    toggleDrawer,
  };
}

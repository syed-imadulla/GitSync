import { PREVIEW_SNAPSHOT } from "../mocks/previewSnapshot";
import type { SystemSnapshot } from "../types/dashboard";

export interface SnapshotProvider {
  getSnapshot(): SystemSnapshot;
}

/**
 * Phase 2 preview provider.
 * In Phase 3, swap this boundary for the backend GET /api/state + SSE (/api/events) provider
 * without rewriting dashboard components.
 */
export function createPreviewSnapshotProvider(): SnapshotProvider {
  return {
    getSnapshot: () => PREVIEW_SNAPSHOT,
  };
}

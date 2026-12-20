import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Activity, AlertCircle, Box, CheckCircle2, RefreshCw } from "lucide-react";
import { fetchHealth } from "./services/api";
import type { HealthResponse } from "./types/api";

type HealthState =
  | { kind: "loading" }
  | { kind: "ok"; data: HealthResponse }
  | { kind: "error"; message: string };

const SWATCHES = [
  { label: "Canvas", value: "var(--bg-canvas)", hex: "#1A1816" },
  { label: "Panel", value: "var(--bg-panel)", hex: "#24201E" },
  { label: "Selected", value: "var(--bg-selected)", hex: "#48281C" },
  { label: "Terracotta", value: "var(--accent-primary)", hex: "#D6744A" },
  { label: "Cream", value: "var(--cream-top)", hex: "#D8C8B8" },
] as const;

export function App() {
  const [health, setHealth] = useState<HealthState>({ kind: "loading" });

  const checkHealth = useCallback(async (signal?: AbortSignal) => {
    setHealth({ kind: "loading" });
    try {
      const data = await fetchHealth(signal);
      setHealth({ kind: "ok", data });
    } catch (err) {
      if (signal?.aborted) return;
      setHealth({
        kind: "error",
        message: err instanceof Error ? err.message : "Backend unavailable",
      });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void checkHealth(controller.signal);
    return () => controller.abort();
  }, [checkHealth]);

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-xl rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 shadow-[var(--shadow-panel)]"
      >
        <header className="mb-5 flex items-center gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--bg-selected)] text-[var(--accent-primary)]">
            <Box className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-primary)]">GitSync</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Phase 1 Foundation Smoke Check — Dashboard arrives in Phase 2
            </p>
          </div>
        </header>

        <section
          aria-live="polite"
          className="mb-5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel-inset)] p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-medium tracking-wide text-[var(--text-secondary)] uppercase">
              <Activity className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              Backend Health (/api/health)
            </span>
            <button
              type="button"
              onClick={() => void checkHealth()}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>

          {health.kind === "loading" && (
            <p className="text-sm text-[var(--text-secondary)]">Connecting to backend…</p>
          )}

          {health.kind === "error" && (
            <div className="flex items-start gap-2 text-sm text-[var(--status-failed)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{health.message}</span>
            </div>
          )}

          {health.kind === "ok" && (
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-[var(--status-synced)]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span className="font-medium">Connected — status: {health.data.status}</span>
              </div>
              <dl className="grid grid-cols-2 gap-2 pt-1 font-[var(--font-mono)] text-xs text-[var(--text-secondary)]">
                <div>mode: {health.data.mode}</div>
                <div>uptimeSec: {health.data.uptimeSec}s</div>
                <div>gitConnected: {String(health.data.gitConnected)}</div>
                <div>dockerConnected: {String(health.data.dockerConnected)}</div>
              </dl>
            </div>
          )}
        </section>

        <div>
          <p className="mb-2 text-xs text-[var(--text-muted)]">Design tokens loaded</p>
          <div className="grid grid-cols-5 gap-2">
            {SWATCHES.map((swatch) => (
              <div key={swatch.label} className="space-y-1 text-center">
                <div
                  className="h-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]"
                  style={{ backgroundColor: swatch.value }}
                  title={`${swatch.label} (${swatch.hex})`}
                />
                <span className="block text-[10px] text-[var(--text-secondary)]">
                  {swatch.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </motion.section>
    </main>
  );
}

export default App;

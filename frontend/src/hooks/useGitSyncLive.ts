import { useCallback, useEffect, useRef, useState } from "react";
import { fetchState } from "../services/api";
import type { SystemSnapshot } from "../types/dashboard";

export type StreamConnection = "connecting" | "live" | "error";

export function useGitSyncLive() {
  const [snapshot, setSnapshot] = useState<SystemSnapshot | null>(null);
  const [connection, setConnection] = useState<StreamConnection>("connecting");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const latestRevisionRef = useRef<number>(-1);

  const applySnapshot = useCallback((next: SystemSnapshot) => {
    if (next.revision < latestRevisionRef.current) {
      return; // Ignore stale out-of-order snapshots.
    }
    latestRevisionRef.current = next.revision;
    setSnapshot(next);
    setConnection("live");
    setErrorMessage(null);
  }, []);

  const retry = useCallback(() => {
    setConnection("connecting");
    setErrorMessage(null);
    setRetryKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    let eventSource: EventSource | null = null;

    setConnection("connecting");
    fetchState(abort.signal)
      .then((initial) => {
        if (abort.signal.aborted) return;
        applySnapshot(initial);

        eventSource = new EventSource("/api/events");
        eventSource.addEventListener("snapshot", (evt) => {
          try {
            const parsed = JSON.parse((evt as MessageEvent<string>).data) as SystemSnapshot;
            applySnapshot(parsed);
          } catch {
            // Ignore malformed stream frame; next full snapshot will resync.
          }
        });
        eventSource.onerror = () => {
          if (!abort.signal.aborted) {
            setConnection("error");
            setErrorMessage("Live connection interrupted. Retrying automatically...");
          }
        };
      })
      .catch((err) => {
        if (abort.signal.aborted) return;
        setConnection("error");
        setErrorMessage(err instanceof Error ? err.message : "Backend unavailable");
      });

    return () => {
      abort.abort();
      eventSource?.close();
    };
  }, [applySnapshot, retryKey]);

  const runAction = useCallback(
    async (action: () => Promise<SystemSnapshot>) => {
      setActionError(null);
      try {
        const next = await action();
        applySnapshot(next);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Action failed");
      }
    },
    [applySnapshot]
  );

  return {
    snapshot,
    connection,
    errorMessage,
    actionError,
    clearActionError: () => setActionError(null),
    retry,
    runAction,
  };
}

import { useEffect } from "react";

/**
 * Runs `task` immediately, then every `intervalMs`, and again whenever the tab
 * becomes visible (browsers throttle timers in background tabs).
 * `task` must be memoized (useCallback) — a new function restarts the poller.
 */
export function usePolling(task: () => Promise<void>, intervalMs: number) {
  useEffect(() => {
    void task();
    const id = setInterval(() => void task(), intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") void task();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [task, intervalMs]);
}

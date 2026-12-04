import { useCallback, useEffect, useState } from "react";
import { fetchHomeMode, updateHomeMode, type HomeMode } from "@/lib/security/home-mode";

type State = {
  status: "loading" | "ready" | "error";
  mode: HomeMode | null;
  saving: boolean;
  error: string | null;
};

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Unknown error");

/** Loads the shared home/away mode and lets the user change it. */
export function useHomeMode() {
  const [state, setState] = useState<State>({
    status: "loading",
    mode: null,
    saving: false,
    error: null,
  });

  const refresh = useCallback(async () => {
    try {
      const mode = await fetchHomeMode();
      setState((prev) => ({ ...prev, status: "ready", mode, error: null }));
    } catch (e) {
      const error = errorMessage(e);
      setState((prev) =>
        prev.status === "ready" ? { ...prev, error } : { ...prev, status: "error", error },
      );
    }
  }, []);

  // Load on mount, and re-sync when the tab becomes visible (the mode may have
  // been changed from another device).
  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const setAway = useCallback(async (away: boolean) => {
    setState((prev) => ({ ...prev, saving: true, error: null }));
    try {
      const mode = await updateHomeMode(away);
      setState((prev) => ({ ...prev, status: "ready", mode, saving: false }));
    } catch (e) {
      setState((prev) => ({ ...prev, saving: false, error: errorMessage(e) }));
    }
  }, []);

  return { ...state, refresh, setAway };
}

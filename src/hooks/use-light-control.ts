import { useCallback, useRef, useState } from "react";
import {
  fetchLightControl,
  LIGHT_SYNC_INTERVAL_MS,
  setLightDesiredState,
  type DeviceControl,
} from "@/lib/lighting";
import { usePolling } from "./use-polling";

type State = {
  status: "loading" | "ready" | "error";
  row: DeviceControl | null;
  /** The last sync failed. The previous row (if any) is kept. */
  syncError: string | null;
  saving: boolean;
  /** The last toggle failed (and was rolled back). */
  actionError: string | null;
};

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Unknown error");

/**
 * Syncs the light's control row every 2 s and lets the user switch it.
 * The switch updates immediately (optimistic) and rolls back if the write fails.
 */
export function useLightControl() {
  const [state, setState] = useState<State>({
    status: "loading",
    row: null,
    syncError: null,
    saving: false,
    actionError: null,
  });

  // A sync that overlaps a write could return the old value and make the
  // switch flicker back. Syncs started before/during a write are discarded.
  const writing = useRef(false);
  const version = useRef(0);

  const sync = useCallback(async () => {
    // Don't poll from background tabs (usePolling syncs again when visible).
    if (writing.current || document.visibilityState === "hidden") return;
    const startedAt = version.current;
    try {
      const row = await fetchLightControl();
      if (startedAt !== version.current) return;
      setState((prev) => ({ ...prev, status: "ready", row, syncError: null }));
    } catch (e) {
      if (startedAt !== version.current) return;
      const syncError = errorMessage(e);
      setState((prev) =>
        prev.status === "ready" ? { ...prev, syncError } : { ...prev, status: "error", syncError },
      );
    }
  }, []);

  usePolling(sync, LIGHT_SYNC_INTERVAL_MS);

  const setOn = useCallback(async (on: boolean) => {
    writing.current = true;
    version.current++;
    setState((prev) => ({
      ...prev,
      saving: true,
      actionError: null,
      row: prev.row && { ...prev.row, desired_state: on },
    }));
    try {
      const row = await setLightDesiredState(on);
      setState((prev) => ({ ...prev, row, saving: false, syncError: null }));
    } catch (e) {
      setState((prev) => ({
        ...prev,
        saving: false,
        actionError: errorMessage(e),
        row: prev.row && { ...prev.row, desired_state: !on },
      }));
    } finally {
      writing.current = false;
      version.current++;
    }
  }, []);

  return { ...state, refresh: sync, setOn };
}

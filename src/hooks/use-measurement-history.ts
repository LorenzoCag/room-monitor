import { useCallback, useRef, useState } from "react";
import { RANGES, REFRESH_INTERVAL_MS, type RangeKey } from "@/lib/config";
import {
  fetchMeasurementsSince,
  mergeMeasurements,
  type Measurement,
} from "@/lib/measurements";
import { usePolling } from "./use-polling";

type State = {
  range: RangeKey;
  status: "loading" | "ready" | "error";
  rows: Measurement[];
  error: string | null;
  /** Epoch ms of the last successful fetch; defines the right edge of the chart. */
  updatedAt: number | null;
};

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Unknown error");

/**
 * Loads the measurements for the selected range (paginated), then on every
 * refresh only fetches rows newer than the last one and trims the old ones.
 */
export function useMeasurementHistory(range: RangeKey) {
  const [state, setState] = useState<State>({
    range,
    status: "loading",
    rows: [],
    error: null,
    updatedAt: null,
  });
  // Authoritative copy of the rows for the active range (state is for rendering).
  const cache = useRef<{ range: RangeKey; rows: Measurement[] }>({ range, rows: [] });
  const inFlight = useRef<RangeKey | null>(null);

  const refresh = useCallback(async () => {
    if (inFlight.current === range) return;
    inFlight.current = range;
    if (cache.current.range !== range) cache.current = { range, rows: [] };

    try {
      const now = Date.now();
      const windowStart = now - RANGES[range].ms;
      const last = cache.current.rows.at(-1);
      const fresh = await fetchMeasurementsSince(
        last ? last.created_at : new Date(windowStart).toISOString(),
        !last,
      );
      if (cache.current.range !== range) return; // range changed while fetching

      const rows = mergeMeasurements(cache.current.rows, fresh, windowStart);
      cache.current = { range, rows };
      setState({ range, status: "ready", rows, error: null, updatedAt: now });
    } catch (e) {
      if (cache.current.range !== range) return;
      setState((prev) =>
        prev.range === range && prev.status === "ready"
          ? { ...prev, error: errorMessage(e) }
          : { range, status: "error", rows: [], error: errorMessage(e), updatedAt: null },
      );
    } finally {
      if (inFlight.current === range) inFlight.current = null;
    }
  }, [range]);

  usePolling(refresh, REFRESH_INTERVAL_MS);

  // While the newly selected range hasn't loaded yet, report "loading".
  if (state.range !== range) {
    return { status: "loading" as const, rows: [], error: null, updatedAt: null, refresh };
  }
  return { ...state, refresh };
}

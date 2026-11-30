import { useCallback, useState } from "react";
import { REFRESH_INTERVAL_MS } from "@/lib/config";
import { fetchLatestMeasurement, type Measurement } from "@/lib/measurements";
import { usePolling } from "./use-polling";

type State = {
  status: "loading" | "ready" | "error";
  data: Measurement | null;
  /** Set when the latest refresh failed. Previous data (if any) is kept. */
  error: string | null;
};

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Unknown error");

export function useLatestMeasurement() {
  const [state, setState] = useState<State>({ status: "loading", data: null, error: null });

  const refresh = useCallback(async () => {
    try {
      const data = await fetchLatestMeasurement();
      setState({ status: "ready", data, error: null });
    } catch (e) {
      setState((prev) =>
        prev.status === "ready"
          ? { ...prev, error: errorMessage(e) }
          : { status: "error", data: null, error: errorMessage(e) },
      );
    }
  }, []);

  usePolling(refresh, REFRESH_INTERVAL_MS);
  return { ...state, refresh };
}

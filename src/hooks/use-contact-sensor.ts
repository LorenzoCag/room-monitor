import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { REFRESH_INTERVAL_MS } from "@/lib/config";
import { getSupabase } from "@/lib/supabase/client";
import { toTransitions } from "@/lib/security/contact-activity";
import {
  fetchEventsSince,
  fetchLastEventBefore,
  mergeEvents,
  parseContactEvent,
  type ContactEvent,
} from "@/lib/security/contact-events";
import {
  ACTIVITY_RANGES,
  activityRangeStart,
  type ActivityRangeKey,
} from "@/lib/security/ranges";
import type { SecuritySensor } from "@/lib/security/sensors";

/** State of the Realtime subscription (the dashboard's link to Supabase, not the device). */
export type Connection = "connecting" | "live" | "disconnected";

type Cache = {
  /** Widest range loaded so far (null until the first load completes). */
  loaded: ActivityRangeKey | null;
  /** Newest `created_at` obtained via a query (not Realtime); the catch-up cursor. */
  cursorIso: string;
  /** Last event before the loaded window: the state the window started in. */
  baseline: ContactEvent | null;
  events: ContactEvent[];
};

type View = {
  status: "loading" | "ready" | "error";
  loaded: ActivityRangeKey | null;
  baseline: ContactEvent | null;
  events: ContactEvent[];
  /** Set when the latest refresh failed. Previously loaded data is kept. */
  error: string | null;
};

const EMPTY_CACHE: Cache = { loaded: null, cursorIso: "", baseline: null, events: [] };
const INITIAL_VIEW: View = {
  status: "loading",
  loaded: null,
  baseline: null,
  events: [],
  error: null,
};

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Unknown error");
const later = (a: string, b: string) => (Date.parse(a) >= Date.parse(b) ? a : b);

/**
 * Loads the events of an open/closed sensor for the selected range and keeps
 * them current: Supabase Realtime pushes new rows, a catch-up query runs after
 * every (re)subscribe, and while Realtime is unavailable the hook falls back to
 * polling. Widening the range only fetches the extra history.
 */
export function useContactSensor(sensor: SecuritySensor, range: ActivityRangeKey) {
  const [view, setView] = useState<View>(INITIAL_VIEW);
  const [connection, setConnection] = useState<Connection>("connecting");
  // Authoritative copy of the data (state is for rendering).
  const cache = useRef<Cache>(EMPTY_CACHE);
  // Refreshes run one at a time so a catch-up never races a full load.
  const queue = useRef<Promise<void>>(Promise.resolve());

  const publish = useCallback((next: Cache, error: string | null) => {
    cache.current = next;
    if (next.loaded === null) return;
    setView({
      status: "ready",
      loaded: next.loaded,
      baseline: next.baseline,
      events: next.events,
      error,
    });
  }, []);

  const refresh = useCallback(() => {
    const run = async () => {
      const current = cache.current;
      const needsFullLoad =
        current.loaded === null ||
        ACTIVITY_RANGES[range].rank > ACTIVITY_RANGES[current.loaded].rank;

      try {
        if (needsFullLoad) {
          const sinceIso = new Date(activityRangeStart(range, Date.now())).toISOString();
          const [baseline, events] = await Promise.all([
            fetchLastEventBefore(sensor, sinceIso),
            fetchEventsSince(sensor, sinceIso, true),
          ]);
          const latest = cache.current;
          publish(
            {
              loaded: range,
              cursorIso: later(latest.cursorIso || sinceIso, events.at(-1)?.created_at ?? sinceIso),
              baseline,
              events: mergeEvents(latest.events, events),
            },
            null,
          );
        } else {
          // Inclusive on purpose: re-reading the cursor row is harmless (deduped by id)
          // and guarantees nothing is skipped.
          const fresh = await fetchEventsSince(sensor, current.cursorIso, true);
          const latest = cache.current;
          publish(
            {
              ...latest,
              cursorIso: later(latest.cursorIso, fresh.at(-1)?.created_at ?? latest.cursorIso),
              events: mergeEvents(latest.events, fresh),
            },
            null,
          );
        }
      } catch (e) {
        const message = errorMessage(e);
        setView((prev) =>
          prev.status === "ready"
            ? { ...prev, error: message }
            : { ...INITIAL_VIEW, status: "error", error: message },
        );
      }
    };
    queue.current = queue.current.then(run);
    return queue.current;
  }, [sensor, range, publish]);

  // Initial load, and again when a wider range needs more history.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // The Realtime callback must always call the latest `refresh`.
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // Realtime: new events are pushed to the browser as they are inserted.
  useEffect(() => {
    const supabase = getSupabase();
    let active = true;

    const channel = supabase
      .channel(`security:${sensor.table}:${sensor.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: sensor.table,
          filter: `device_id=eq.${sensor.id}`,
        },
        (payload) => {
          const row = parseContactEvent(payload.new);
          if (!active || !row || row.device_id !== sensor.id) return;
          const next = { ...cache.current, events: mergeEvents(cache.current.events, [row]) };
          cache.current = next;
          // Before the first load completes the row is only stashed; the load merges it in.
          if (next.loaded === null) return;
          setView((prev) => ({ ...prev, status: "ready", events: next.events }));
        },
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setConnection("live");
          // Pick up anything inserted before the subscription was established
          // or while it was down.
          void refreshRef.current();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnection("disconnected");
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [sensor]);

  // Safety net: poll while Realtime is down (or the first load failed), and
  // catch up whenever the tab becomes visible (background tabs can drop sockets).
  const needsPolling = connection !== "live" || view.status === "error";
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    const id = needsPolling ? setInterval(() => void refresh(), REFRESH_INTERVAL_MS) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (id !== undefined) clearInterval(id);
    };
  }, [needsPolling, refresh]);

  const transitions = useMemo(
    () => toTransitions(view.events, view.baseline),
    [view.events, view.baseline],
  );

  // The status card only needs *some* history; the feed needs the selected range.
  const covered = view.loaded !== null && ACTIVITY_RANGES[view.loaded].rank >= ACTIVITY_RANGES[range].rank;
  const rangeStatus: "loading" | "ready" | "error" =
    view.status !== "ready" ? view.status : covered ? "ready" : view.error ? "error" : "loading";

  return {
    status: view.status,
    rangeStatus,
    error: view.error,
    transitions,
    connection,
    refresh,
  };
}

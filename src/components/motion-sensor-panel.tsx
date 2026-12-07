"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { usePolling } from "@/hooks/use-polling";
import {
  formatDateTime,
  formatDayHeading,
  formatRelativeTime,
  formatTimeOfDay,
} from "@/lib/format";
import type { SecuritySensor } from "@/lib/security/sensors";
import { getSupabase } from "@/lib/supabase/client";
import { MetricCard } from "./metric-card";
import { EmptyPanel, ErrorPanel, WarningBanner } from "./panels";

type MotionEvent = { id: number; created_at: string };

/** How many events are loaded (newest first); the total count is fetched separately. */
const LOAD_LIMIT = 100;
/** Events shown in the activity list before "Show more". */
const PAGE = 10;
/** Motion this recent counts as "happening now". */
const ACTIVE_WINDOW_MS = 2 * 60_000;
const HOUR_MS = 3_600_000;
const REFRESH_MS = 5_000;

const CARD = "rounded-2xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-neutral-900";

const TONES = {
  active: {
    card: "border-orange-500/40 bg-orange-500/5",
    text: "text-orange-600 dark:text-orange-400",
    dot: "bg-orange-500",
    badge: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  },
  quiet: {
    card: "border-emerald-500/40 bg-emerald-500/5",
    text: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
} as const;

/** Prominent "motion now / all quiet" status. */
function MotionStatusCard({
  title,
  loading,
  lastMs,
  nowMs,
}: {
  title: string;
  loading: boolean;
  /** Time of the most recent motion since Away started, or null if none. */
  lastMs: number | null;
  nowMs: number;
}) {
  const active = lastMs !== null && nowMs - lastMs <= ACTIVE_WINDOW_MS;
  const tone = TONES[active ? "active" : "quiet"];

  return (
    <section className={`rounded-2xl border p-5 shadow-sm ${loading ? "border-black/10 bg-white dark:border-white/10 dark:bg-neutral-900" : tone.card}`}>
      <header className="flex items-center justify-between text-sm font-medium text-neutral-500 dark:text-neutral-400">
        <h2>{title}</h2>
        <span aria-hidden>🏃</span>
      </header>

      {loading ? (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label={`Loading ${title}`}>
          <div className="h-10 w-40 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-5 w-40 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-800" />
        </div>
      ) : (
        <>
          <p
            aria-live="polite"
            className={`mt-3 flex items-center gap-3 text-3xl font-semibold ${tone.text}`}
          >
            <span className="relative flex h-3 w-3 shrink-0" aria-hidden>
              {active && (
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${tone.dot}`}
                />
              )}
              <span className={`relative inline-flex h-3 w-3 rounded-full ${tone.dot}`} />
            </span>
            {active ? "Motion detected" : "All quiet"}
          </p>
          <div className="mt-2 space-y-1 text-sm text-neutral-500 dark:text-neutral-400">
            <p>
              <span
                className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${tone.badge}`}
              >
                {lastMs === null
                  ? "No motion since you left"
                  : `Last motion ${formatRelativeTime(lastMs, nowMs)}`}
              </span>
            </p>
            {lastMs !== null && <p>{formatDateTime(lastMs)}</p>}
          </div>
        </>
      )}
    </section>
  );
}

/** Motion events, newest first, grouped by local day. */
function MotionActivityList({ events, nowMs }: { events: MotionEvent[]; nowMs: number }) {
  const [visible, setVisible] = useState(PAGE);

  const groups = useMemo(() => {
    const result: { heading: string; items: { id: number; atMs: number }[] }[] = [];
    for (const event of events.slice(0, visible)) {
      const atMs = Date.parse(event.created_at);
      const heading = formatDayHeading(atMs, nowMs);
      const group = result.at(-1);
      if (group && group.heading === heading) group.items.push({ id: event.id, atMs });
      else result.push({ heading, items: [{ id: event.id, atMs }] });
    }
    return result;
  }, [events, visible, nowMs]);

  return (
    <div>
      <ol className="space-y-3">
        {groups.map((group) => (
          <li key={group.heading}>
            <h4 className="text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              {group.heading}
            </h4>
            <ul className="mt-1 divide-y divide-black/5 dark:divide-white/10">
              {group.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-orange-500" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">Motion detected</p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        {formatRelativeTime(item.atMs, nowMs)}
                      </p>
                    </div>
                  </div>
                  <time
                    dateTime={new Date(item.atMs).toISOString()}
                    className="shrink-0 text-sm tabular-nums text-neutral-500 dark:text-neutral-400"
                  >
                    {formatTimeOfDay(item.atMs)}
                  </time>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      {events.length > visible && (
        <button
          type="button"
          onClick={() => setVisible((v) => v + PAGE)}
          className="mt-3 w-full rounded-lg border border-black/10 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100 dark:border-white/10 dark:hover:bg-neutral-800"
        >
          Show more ({events.length - visible} older)
        </button>
      )}
    </div>
  );
}

/**
 * Status, stats and activity feed for the room's motion sensor. Events are
 * only recorded while Away mode is on, so everything here is "since you left".
 * `now` is the dashboard clock (0 until mounted).
 */
export function MotionSensorPanel({
  sensor,
  now,
  awaySinceMs,
}: {
  sensor: SecuritySensor;
  now: number;
  awaySinceMs: number;
}) {
  const [events, setEvents] = useState<MotionEvent[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fetching = useRef(false);
  const refresh = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    try {
      const { data, error, count } = await getSupabase()
        .from(sensor.table)
        .select("id, created_at", { count: "exact" })
        .eq("device_id", sensor.id)
        .gte("created_at", new Date(awaySinceMs).toISOString())
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(LOAD_LIMIT);
      if (error) throw new Error(error.message);
      setEvents(data);
      setTotal(count ?? data.length);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unknown error");
    } finally {
      fetching.current = false;
    }
  }, [sensor.id, sensor.table, awaySinceMs]);

  usePolling(refresh, REFRESH_MS);

  const clockReady = now > 0;
  const loading = !events || !clockReady;
  const lastMs = events?.[0] ? Date.parse(events[0].created_at) : null;

  // Detections in the past hour, from the loaded events ("100+" if capped).
  const lastHour = useMemo(() => {
    if (!events || !clockReady) return null;
    const n = events.filter((e) => now - Date.parse(e.created_at) <= HOUR_MS).length;
    return n === events.length && total > events.length ? `${n}+` : String(n);
  }, [events, clockReady, now, total]);

  return (
    <div className="space-y-4" aria-label={sensor.label} role="group">
      {error && !events && (
        <ErrorPanel
          title="Couldn't load motion activity"
          message={error}
          onRetry={() => void refresh()}
        />
      )}
      {error && events && (
        <WarningBanner>
          Couldn&apos;t refresh motion activity ({error}). Showing the last known activity.
        </WarningBanner>
      )}

      {!(error && !events) && (
        <>
          {!loading && (
            <div
              role="status"
              className={`rounded-2xl border px-4 py-3 text-sm ${
                total > 0
                  ? "border-orange-500/40 bg-orange-500/5 text-orange-800 dark:text-orange-200"
                  : "border-emerald-500/40 bg-emerald-500/5 text-emerald-800 dark:text-emerald-200"
              }`}
            >
              {total > 0 ? (
                <>
                  <span className="font-medium">
                    Motion detected {total} {total === 1 ? "time" : "times"} since you left
                  </span>
                  {lastMs !== null && ` · last at ${formatDateTime(lastMs)}`}
                </>
              ) : (
                <>
                  <span className="font-medium">No motion since you left</span>
                  {` · away since ${formatDateTime(awaySinceMs)}`}
                </>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <MotionStatusCard title={sensor.label} loading={loading} lastMs={lastMs} nowMs={now} />
            <MetricCard
              title="Detections since you left"
              icon="👁️"
              loading={loading}
              value={loading ? null : String(total)}
              unit={total === 1 ? "time" : "times"}
              footer={loading ? null : `Away since ${formatDateTime(awaySinceMs)}`}
            />
            <MetricCard
              title="Last hour"
              icon="⏱️"
              loading={loading}
              value={lastHour}
              unit={lastHour === "1" ? "detection" : "detections"}
            />
          </div>

          <section className={CARD} aria-label={`${sensor.label} activity`}>
            <h3 className="text-sm font-medium text-neutral-500 dark:text-neutral-400">Activity</h3>
            <div className="mt-4">
              {loading || !events ? (
                <div
                  className="flex h-24 items-center justify-center text-sm text-neutral-500 dark:text-neutral-400"
                  aria-busy="true"
                >
                  Loading activity…
                </div>
              ) : events.length === 0 ? (
                <EmptyPanel title="No motion yet">
                  Detections will show up here while you&apos;re away.
                </EmptyPanel>
              ) : (
                <>
                  <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">
                    {total} {total === 1 ? "detection" : "detections"} since you left
                    {total > events.length && ` · showing the latest ${events.length}`}
                  </p>
                  <MotionActivityList events={events} nowMs={now} />
                </>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

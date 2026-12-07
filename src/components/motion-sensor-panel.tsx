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
import { ExpandableCard } from "./expandable-card";
import { ErrorPanel, WarningBanner } from "./panels";

type MotionEvent = { id: number; created_at: string };

/** How many events are loaded (newest first); the total count is fetched separately. */
const LOAD_LIMIT = 100;
/** Motion this recent counts as "happening now". */
const ACTIVE_WINDOW_MS = 2 * 60_000;
const HOUR_MS = 3_600_000;
const REFRESH_MS = 5_000;

const MUTED = "text-neutral-500 dark:text-neutral-400";

const TONES = {
  active: {
    card: "border-orange-500/40 bg-linear-to-br from-orange-500/15 via-orange-500/5 to-transparent",
    text: "text-orange-600 dark:text-orange-400",
    iconBg: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
    ring: "bg-orange-500",
    pill: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  },
  quiet: {
    card: "border-emerald-500/40 bg-linear-to-br from-emerald-500/15 via-emerald-500/5 to-transparent",
    text: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    ring: "bg-emerald-500",
    pill: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
} as const;

/** Radar / motion-wave icon. */
function RadarIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <path d="M16.2 7.8a6 6 0 0 1 0 8.4" />
      <path d="M7.8 16.2a6 6 0 0 1 0-8.4" />
      <path d="M19.1 4.9a10 10 0 0 1 0 14.2" />
      <path d="M4.9 19.1a10 10 0 0 1 0-14.2" />
    </svg>
  );
}

/** Events shown in the recent-detections list before "Show more". */
const PAGE = 5;

/**
 * Compact status tile: live status with a small radar icon and the key
 * numbers on one line. Click it to see the last 24 hours and recent detections.
 */
function MotionHero({
  title,
  loading,
  events,
  lastMs,
  nowMs,
  awaySinceMs,
  total,
  lastHour,
}: {
  title: string;
  loading: boolean;
  events: MotionEvent[];
  /** Most recent motion since Away started, or null if none. */
  lastMs: number | null;
  nowMs: number;
  awaySinceMs: number;
  total: number;
  lastHour: string | null;
}) {
  const active = lastMs !== null && nowMs - lastMs <= ACTIVE_WINDOW_MS;
  const tone = TONES[active ? "active" : "quiet"];

  return (
    <ExpandableCard
      className={`rounded-2xl border px-5 py-4 shadow-sm ${
        loading ? "border-black/10 bg-white dark:border-white/10 dark:bg-neutral-900" : tone.card
      }`}
      ariaLabel={title}
      disabled={loading}
      details={
        events.length === 0 ? (
          <p className={`text-sm ${MUTED}`}>
            No motion yet. Detections will show up here while you&apos;re away.
          </p>
        ) : (
          <div className="space-y-5">
            <HourlyChart events={events} nowMs={nowMs} />
            <MotionActivityList events={events} nowMs={nowMs} />
            <p className={`text-xs ${MUTED}`}>
              {total} {total === 1 ? "detection" : "detections"} since you left (
              {formatDateTime(awaySinceMs)})
              {total > events.length && ` · showing the latest ${events.length}`}
            </p>
          </div>
        )
      }
    >
      {loading ? (
        <div className="flex items-center gap-4" aria-busy="true" aria-label={`Loading ${title}`}>
          <div className="h-12 w-12 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-800" />
          <div className="space-y-2">
            <div className="h-6 w-40 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-800" />
            <div className="h-4 w-56 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-800" />
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-4 pr-7">
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center" aria-hidden>
            {active && (
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-30 ${tone.ring}`}
              />
            )}
            <span
              className={`relative flex h-12 w-12 items-center justify-center rounded-full ${tone.iconBg}`}
            >
              <RadarIcon className={`h-6 w-6 ${active ? "" : "opacity-70"}`} />
            </span>
          </span>

          <div className="min-w-0">
            <p className={`text-xs font-medium ${MUTED}`}>{title}</p>
            <p aria-live="polite" className={`text-xl font-semibold leading-tight ${tone.text}`}>
              {active ? "Motion detected" : "All quiet"}
            </p>
            <p className={`mt-0.5 text-sm tabular-nums ${MUTED}`}>
              {lastMs === null
                ? "No motion since you left"
                : `Last motion ${formatRelativeTime(lastMs, nowMs)}`}
              {" · "}
              {total} since you left
              {lastHour !== null && ` · ${lastHour} in the last hour`}
            </p>
          </div>
        </div>
      )}
    </ExpandableCard>
  );
}

/** Recent detections, newest first, grouped by local day. */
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
      <h4 className={`text-xs font-medium uppercase tracking-wide ${MUTED}`}>Recent detections</h4>
      <ol className="mt-1 space-y-3">
        {groups.map((group) => (
          <li key={group.heading}>
            <p className={`text-xs ${MUTED}`}>{group.heading}</p>
            <ul className="divide-y divide-black/5 dark:divide-white/10">
              {group.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-1.5">
                  <div className="flex items-center gap-3">
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-orange-500" />
                    <p className="text-sm font-medium">Motion detected</p>
                  </div>
                  <time
                    dateTime={new Date(item.atMs).toISOString()}
                    className={`shrink-0 text-sm tabular-nums ${MUTED}`}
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

/** Detections per hour over the last 24 hours. */
function HourlyChart({ events, nowMs }: { events: MotionEvent[]; nowMs: number }) {
  const buckets = useMemo(() => {
    const currentStart = Math.floor(nowMs / HOUR_MS) * HOUR_MS;
    const result = Array.from({ length: 24 }, (_, i) => ({
      start: currentStart - (23 - i) * HOUR_MS,
      count: 0,
    }));
    const first = result[0].start;
    for (const event of events) {
      const at = Date.parse(event.created_at);
      if (at < first) continue;
      const index = Math.min(23, Math.floor((at - first) / HOUR_MS));
      result[index].count++;
    }
    return result;
  }, [events, nowMs]);

  const max = Math.max(...buckets.map((b) => b.count));
  const peak = max > 0 ? buckets.find((b) => b.count === max)! : null;
  const hourLabel = (ms: number) =>
    new Date(ms).toLocaleTimeString(undefined, { hour: "numeric" });
  const plural = (n: number) => `${n} ${n === 1 ? "detection" : "detections"}`;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className={`text-xs font-medium uppercase tracking-wide ${MUTED}`}>Last 24 hours</h4>
        {peak && (
          <p className={`text-xs ${MUTED}`}>
            Busiest: {hourLabel(peak.start)} · {plural(peak.count)}
          </p>
        )}
      </div>

      <div
        role="img"
        aria-label={`Detections per hour over the last 24 hours. ${
          peak ? `Busiest hour ${hourLabel(peak.start)} with ${plural(peak.count)}.` : "None detected."
        }`}
        className="mt-3 flex h-16 items-end gap-1"
      >
        {buckets.map((b, i) => {
          const isCurrent = i === buckets.length - 1;
          return (
            <div
              key={b.start}
              title={`${hourLabel(b.start)}: ${plural(b.count)}`}
              className="flex h-full flex-1 items-end"
            >
              <div
                className={`w-full rounded-t-sm transition-all duration-300 ${
                  b.count > 0
                    ? isCurrent
                      ? "bg-orange-500"
                      : "bg-orange-400/80 dark:bg-orange-400/70"
                    : "bg-neutral-200 dark:bg-neutral-800"
                }`}
                style={{ height: b.count > 0 ? `${Math.max(12, (b.count / max) * 100)}%` : "4px" }}
              />
            </div>
          );
        })}
      </div>

      <div className={`mt-1.5 flex justify-between text-[11px] tabular-nums ${MUTED}`} aria-hidden>
        <span>{hourLabel(buckets[0].start)}</span>
        <span>{hourLabel(buckets[12].start)}</span>
        <span>Now</span>
      </div>
    </div>
  );
}

/**
 * Status for the room's motion sensor; click it to see the last 24 hours. Events
 * are only recorded while Away mode is on, so everything here is "since you
 * left". `now` is the dashboard clock (0 until mounted).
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
        <MotionHero
          title={sensor.label}
          loading={loading}
          events={events ?? []}
          lastMs={lastMs}
          nowMs={now}
          awaySinceMs={awaySinceMs}
          total={total}
          lastHour={lastHour}
        />
      )}
    </div>
  );
}

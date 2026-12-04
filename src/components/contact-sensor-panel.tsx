"use client";

import { useMemo, useState } from "react";
import { formatDateTime, formatDuration } from "@/lib/format";
import { summarize } from "@/lib/security/contact-activity";
import {
  ACTIVITY_RANGES,
  activityRangeStart,
  rangeCovering,
  widerRange,
  type ActivityRangeKey,
} from "@/lib/security/ranges";
import type { SecuritySensor } from "@/lib/security/sensors";
import { useContactSensor, type Connection } from "@/hooks/use-contact-sensor";
import { ActivityList } from "./activity-list";
import { ContactStatusCard } from "./contact-status-card";
import { MetricCard } from "./metric-card";
import { EmptyPanel, ErrorPanel, WarningBanner } from "./panels";
import { SegmentedControl } from "./segmented-control";

const RANGE_OPTIONS = (Object.keys(ACTIVITY_RANGES) as ActivityRangeKey[]).map((key) => ({
  key,
  label: ACTIVITY_RANGES[key].label,
}));

const CARD = "rounded-2xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-neutral-900";

function LiveIndicator({ connection }: { connection: Connection }) {
  const { dot, label } = {
    live: { dot: "bg-emerald-500", label: "Live" },
    connecting: { dot: "bg-neutral-400", label: "Connecting…" },
    disconnected: { dot: "bg-yellow-500", label: "Reconnecting…" },
  }[connection];
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400"
      title="Live updates from the database"
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
      {label}
    </span>
  );
}

/**
 * Status, today's stats and filterable activity feed for one open/closed
 * sensor (door or window). `now` is the dashboard clock (0 until mounted).
 * `awaySinceMs` is when Away mode started; openings since then are highlighted.
 */
export function ContactSensorPanel({
  sensor,
  now,
  awaySinceMs,
}: {
  sensor: SecuritySensor;
  now: number;
  awaySinceMs: number;
}) {
  const [range, setRange] = useState<ActivityRangeKey>("today");
  // Always load enough history to cover the whole away period.
  const loadRange = widerRange(range, rangeCovering(awaySinceMs, now));
  const data = useContactSensor(sensor, loadRange);

  const clockReady = now > 0;
  const summary = useMemo(
    () =>
      data.status === "ready" && clockReady
        ? summarize(data.transitions, {
            nowMs: now,
            rangeStartMs: activityRangeStart(range, now),
            todayStartMs: activityRangeStart("today", now),
            awaySinceMs,
          })
        : null,
    [data.status, data.transitions, clockReady, now, range, awaySinceMs],
  );

  const loading = data.status === "loading" || (data.status === "ready" && !clockReady);
  const noEvents = summary !== null && summary.current === null;
  const noun = sensor.kind === "window" ? "window" : "door";

  return (
    <div className="space-y-4">
      {data.status === "error" && (
        <ErrorPanel
          title={`Couldn't load ${noun} activity`}
          message={data.error ?? "Unknown error"}
          onRetry={() => void data.refresh()}
        />
      )}
      {data.status === "ready" && data.error && (
        <WarningBanner>
          Couldn&apos;t refresh {noun} activity ({data.error}). Showing the last known state.
        </WarningBanner>
      )}
      {data.status === "ready" && data.connection === "disconnected" && (
        <WarningBanner>
          Live updates are disconnected. Reconnecting automatically; until then new events appear
          within a minute.
        </WarningBanner>
      )}

      {noEvents && (
        <EmptyPanel title={`No ${noun} events yet`}>
          Nothing was found for device “{sensor.id}”. Check that the sensor is uploading and that
          this account has permission to read its events.
        </EmptyPanel>
      )}

      {data.status !== "error" && !noEvents && (
        <>
          {summary?.sinceAway && (
            <div
              role="status"
              className={`rounded-2xl border px-4 py-3 text-sm ${
                summary.sinceAway.openings > 0
                  ? "border-orange-500/40 bg-orange-500/5 text-orange-800 dark:text-orange-200"
                  : "border-emerald-500/40 bg-emerald-500/5 text-emerald-800 dark:text-emerald-200"
              }`}
            >
              {summary.sinceAway.openings > 0 ? (
                <>
                  <span className="font-medium">
                    Opened {summary.sinceAway.openings}{" "}
                    {summary.sinceAway.openings === 1 ? "time" : "times"} since you left
                  </span>
                  {summary.sinceAway.lastOpenedMs !== null &&
                    ` · last at ${formatDateTime(summary.sinceAway.lastOpenedMs)}`}
                </>
              ) : (
                <>
                  <span className="font-medium">No openings since you left</span>
                  {` · away since ${formatDateTime(awaySinceMs)}`}
                </>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <ContactStatusCard
              title={sensor.label}
              icon={sensor.kind === "window" ? "🪟" : "🚪"}
              loading={loading}
              state={summary?.current ?? null}
              nowMs={now}
            />
            <MetricCard
              title="Openings today"
              icon="🔓"
              loading={loading}
              value={summary ? String(summary.today.openings) : null}
              unit={summary?.today.openings === 1 ? "time" : "times"}
            />
            <MetricCard
              title="Open time today"
              icon="⏱️"
              loading={loading}
              value={summary ? formatDuration(summary.today.openMs) : null}
              unit=""
            />
          </div>

          <section className={CARD} aria-label={`${sensor.label} activity`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
                  Activity
                </h3>
                <LiveIndicator connection={data.connection} />
              </div>
              <SegmentedControl
                label="Activity period"
                value={range}
                onChange={setRange}
                options={RANGE_OPTIONS}
              />
            </div>

            <div className="mt-4">
              {data.rangeStatus === "error" && (
                <ErrorPanel
                  title="Couldn't load this period"
                  message={data.error ?? "Unknown error"}
                  onRetry={() => void data.refresh()}
                />
              )}
              {(loading || data.rangeStatus === "loading") && (
                <div
                  className="flex h-40 items-center justify-center text-sm text-neutral-500 dark:text-neutral-400"
                  aria-busy="true"
                >
                  Loading activity…
                </div>
              )}
              {!loading && data.rangeStatus === "ready" && summary && (
                <>
                  {summary.feed.length === 0 ? (
                    <div className="flex h-40 items-center justify-center text-sm text-neutral-500 dark:text-neutral-400">
                      No {noun} activity in this period
                    </div>
                  ) : (
                    <>
                      <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">
                        {summary.rangeOpenings} {summary.rangeOpenings === 1 ? "opening" : "openings"}
                        {" · "}
                        {summary.feed.length} {summary.feed.length === 1 ? "event" : "events"}
                      </p>
                      <ActivityList key={range} items={summary.feed} nowMs={now} />
                    </>
                  )}
                </>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

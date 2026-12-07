"use client";

import { useMemo, useState } from "react";
import { formatDuration, formatRelativeTime } from "@/lib/format";
import { summarize } from "@/lib/security/contact-activity";
import {
  ACTIVITY_RANGES,
  activityRangeStart,
  rangeCovering,
  widerRange,
  type ActivityRangeKey,
} from "@/lib/security/ranges";
import type { SecuritySensor } from "@/lib/security/sensors";
import { useContactSensor } from "@/hooks/use-contact-sensor";
import { ActivityList } from "./activity-list";
import { ContactStatusCard } from "./contact-status-card";
import { ExpandableCard } from "./expandable-card";
import { MetricCard } from "./metric-card";
import { EmptyPanel, ErrorPanel, WarningBanner } from "./panels";
import { SegmentedControl } from "./segmented-control";

const RANGE_OPTIONS = (Object.keys(ACTIVITY_RANGES) as ActivityRangeKey[]).map((key) => ({
  key,
  label: ACTIVITY_RANGES[key].label,
}));

const MUTED = "text-neutral-500 dark:text-neutral-400";

/**
 * Status and today's stats for one open/closed sensor (door or window), plus a
 * compact "Recent openings" tile that expands to the full history. Click the
 * status card for more detail. `now` is the dashboard clock (0 until mounted).
 * `awaySinceMs` is when Away mode started.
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

  // Most recent opening in the loaded history (the feed is newest first).
  const lastOpenedMs = summary?.feed.find((t) => t.isOpen)?.atMs ?? null;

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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ContactStatusCard
            title={sensor.label}
            icon={sensor.kind === "window" ? "🪟" : "🚪"}
            loading={loading}
            state={summary?.current ?? null}
            nowMs={now}
            awaySinceMs={awaySinceMs}
            sinceAway={summary?.sinceAway ?? null}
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

        <ExpandableCard
          className="rounded-2xl border border-black/10 bg-white px-5 py-3 shadow-sm dark:border-white/10 dark:bg-neutral-900"
          ariaLabel={`${sensor.label} recent openings`}
          disabled={loading}
          details={
            <div className="space-y-4">
              <SegmentedControl
                label="Activity period"
                value={range}
                onChange={setRange}
                options={RANGE_OPTIONS}
              />
              {data.rangeStatus === "error" && (
                <ErrorPanel
                  title="Couldn't load this period"
                  message={data.error ?? "Unknown error"}
                  onRetry={() => void data.refresh()}
                />
              )}
              {data.rangeStatus === "loading" && (
                <p className={`py-6 text-center text-sm ${MUTED}`} aria-busy="true">
                  Loading activity…
                </p>
              )}
              {data.rangeStatus === "ready" && summary && (
                <>
                  {summary.feed.length === 0 ? (
                    <p className={`py-6 text-center text-sm ${MUTED}`}>
                      No {noun} activity in this period
                    </p>
                  ) : (
                    <>
                      <p className={`text-sm ${MUTED}`}>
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
          }
        >
          <div className="pr-7">
            <h3 className="text-sm font-medium">Recent openings</h3>
            <p className={`text-xs ${MUTED}`}>
              {loading || !summary
                ? "Loading…"
                : lastOpenedMs === null
                  ? "No openings in the loaded history"
                  : `Last opened ${formatRelativeTime(lastOpenedMs, now)}`}
            </p>
          </div>
        </ExpandableCard>
        </>
      )}
    </div>
  );
}

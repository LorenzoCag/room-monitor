"use client";

import { useMemo } from "react";
import { formatDuration } from "@/lib/format";
import { summarize } from "@/lib/security/contact-activity";
import { activityRangeStart, rangeCovering, widerRange } from "@/lib/security/ranges";
import type { SecuritySensor } from "@/lib/security/sensors";
import { useContactSensor } from "@/hooks/use-contact-sensor";
import { ContactStatusCard } from "./contact-status-card";
import { MetricCard } from "./metric-card";
import { EmptyPanel, ErrorPanel, WarningBanner } from "./panels";

/**
 * Status and today's stats for one open/closed sensor (door or window); click
 * the status card for more detail. `now` is the dashboard clock (0 until
 * mounted). `awaySinceMs` is when Away mode started.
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
  // Always load enough history to cover the whole away period.
  const loadRange = widerRange("today", rangeCovering(awaySinceMs, now));
  const data = useContactSensor(sensor, loadRange);

  const clockReady = now > 0;
  const summary = useMemo(
    () =>
      data.status === "ready" && clockReady
        ? summarize(data.transitions, {
            nowMs: now,
            rangeStartMs: activityRangeStart("today", now),
            todayStartMs: activityRangeStart("today", now),
            awaySinceMs,
          })
        : null,
    [data.status, data.transitions, clockReady, now, awaySinceMs],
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
      )}
    </div>
  );
}

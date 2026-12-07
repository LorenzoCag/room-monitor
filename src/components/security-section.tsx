"use client";

import { SECURITY_SENSORS, type SecuritySensor } from "@/lib/security/sensors";
import { useHomeMode } from "@/hooks/use-home-mode";
import { useNow } from "@/hooks/use-now";
import { ContactSensorPanel } from "./contact-sensor-panel";
import { MotionSensorPanel } from "./motion-sensor-panel";
import { EmptyPanel, ErrorPanel, WarningBanner } from "./panels";
import { SegmentedControl } from "./segmented-control";

type Mode = "home" | "away";

const MODE_OPTIONS: { key: Mode; label: string }[] = [
  { key: "home", label: "Home" },
  { key: "away", label: "Away" },
];

function SensorPanel({
  sensor,
  now,
  awaySinceMs,
}: {
  sensor: SecuritySensor;
  now: number;
  awaySinceMs: number;
}) {
  switch (sensor.kind) {
    case "door":
    case "window":
      return <ContactSensorPanel sensor={sensor} now={now} awaySinceMs={awaySinceMs} />;
    case "motion":
      return <MotionSensorPanel key={awaySinceMs} sensor={sensor} now={now} awaySinceMs={awaySinceMs} />;
  }
}

function Skeleton() {
  return (
    <div
      className="h-32 animate-pulse rounded-2xl bg-neutral-200 dark:bg-neutral-800"
      aria-busy="true"
      aria-label="Loading home security"
    />
  );
}

/**
 * Home security. Monitoring only runs in Away mode; in Home mode the sensors
 * aren't loaded at all (no queries, no live subscription).
 */
export function SecuritySection() {
  const now = useNow(15_000);
  const home = useHomeMode();
  const away = home.mode?.away === true;

  return (
    <section className="space-y-4" aria-label="Home security">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Home security</h2>
        {home.status === "ready" && (
          <SegmentedControl
            label="Home or away"
            value={away ? "away" : "home"}
            onChange={(mode) => void home.setAway(mode === "away")}
            options={MODE_OPTIONS}
            disabled={home.saving}
          />
        )}
      </div>

      {home.status === "loading" && <Skeleton />}

      {home.status === "error" && (
        <ErrorPanel
          title="Couldn't load home mode"
          message={home.error ?? "Unknown error"}
          onRetry={() => void home.refresh()}
        />
      )}

      {home.status === "ready" && home.error && (
        <WarningBanner>Couldn&apos;t update home mode ({home.error}).</WarningBanner>
      )}

      {home.status === "ready" && !away && (
        <EmptyPanel title="You're home">
          Switch to Away to view door activity and record motion while you&apos;re out.
        </EmptyPanel>
      )}

      {home.status === "ready" && away && home.mode && (
        now === 0 ? (
          <Skeleton />
        ) : (
          SECURITY_SENSORS.map((sensor) => (
            <SensorPanel
              key={sensor.id}
              sensor={sensor}
              now={now}
              awaySinceMs={home.mode!.changedAtMs}
            />
          ))
        )
      )}
    </section>
  );
}

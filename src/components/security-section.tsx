"use client";

import { SECURITY_SENSORS, type SecuritySensor } from "@/lib/security/sensors";
import { useNow } from "@/hooks/use-now";
import { ContactSensorPanel } from "./contact-sensor-panel";

function SensorPanel({ sensor, now }: { sensor: SecuritySensor; now: number }) {
  switch (sensor.kind) {
    case "door":
    case "window":
      return <ContactSensorPanel sensor={sensor} now={now} />;
    case "motion":
      // Motion sensors (detected / clear) will get their own panel here.
      return null;
  }
}

/** Home security: one panel per configured sensor (see `SECURITY_SENSORS`). */
export function SecuritySection() {
  const now = useNow(15_000);

  return (
    <section className="space-y-4" aria-label="Home security">
      <h2 className="text-lg font-semibold">Home security</h2>
      {SECURITY_SENSORS.map((sensor) => (
        <SensorPanel key={sensor.id} sensor={sensor} now={now} />
      ))}
    </section>
  );
}

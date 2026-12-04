/**
 * Registry of home-security sensors shown on the dashboard.
 *
 * To add another door or window sensor, append an entry here (its events must
 * have the same shape as `door_events`: id, created_at, device_id, is_open).
 * Motion sensors have a different state model (detected / clear) and need their
 * own panel; `SecuritySection` already switches on `kind` for that.
 */
export type SensorKind = "door" | "window" | "motion";

export type SecuritySensor = {
  /** `device_id` value the sensor uploads under. */
  id: string;
  kind: SensorKind;
  /** Name shown in the UI. */
  label: string;
  /** Supabase table (public schema) holding this sensor's events. */
  table: string;
};

export const DOOR_DEVICE_ID = process.env.NEXT_PUBLIC_DOOR_DEVICE_ID || "door-01";

export const SECURITY_SENSORS: readonly SecuritySensor[] = [
  { id: DOOR_DEVICE_ID, kind: "door", label: "Door", table: "door_events" },
];

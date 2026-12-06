import { getSupabase } from "./supabase/client";

export const LIGHT_DEVICE_ID = process.env.NEXT_PUBLIC_LIGHT_DEVICE_ID || "bedroom-led-01";

/** The device is "offline" after this long without communication. */
export const LIGHT_OFFLINE_AFTER_MS = 90_000;

/** How often the displayed state is re-synced with Supabase. */
export const LIGHT_SYNC_INTERVAL_MS = 2_000;

/**
 * One row of `public.device_controls`.
 * `desired_state` is what the dashboard asks for; `reported_state` is what the
 * device confirms it actually did.
 */
export type DeviceControl = {
  device_id: string;
  desired_state: boolean | null;
  reported_state: boolean | null;
  updated_at: string | null;
  last_seen: string | null;
};

const COLUMNS = "device_id, desired_state, reported_state, updated_at, last_seen";

const bool = (v: unknown) => (typeof v === "boolean" ? v : null);
const text = (v: unknown) => (typeof v === "string" ? v : null);

function parse(raw: unknown): DeviceControl | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.device_id !== "string") return null;
  return {
    device_id: r.device_id,
    desired_state: bool(r.desired_state),
    reported_state: bool(r.reported_state),
    updated_at: text(r.updated_at),
    last_seen: text(r.last_seen),
  };
}

/** The control row for the light, or null if it doesn't exist (or isn't readable). */
export async function fetchLightControl(): Promise<DeviceControl | null> {
  const { data, error } = await getSupabase()
    .from("device_controls")
    .select(COLUMNS)
    .eq("device_id", LIGHT_DEVICE_ID)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return parse(data);
}

/** Ask the device to switch on/off. Only the command columns are written. */
export async function setLightDesiredState(on: boolean): Promise<DeviceControl> {
  const { data, error } = await getSupabase()
    .from("device_controls")
    .update({ desired_state: on, updated_at: new Date().toISOString() })
    .eq("device_id", LIGHT_DEVICE_ID)
    .select(COLUMNS);
  if (error) throw new Error(error.message);
  // RLS silently filters out rows the user may not update.
  const row = parse(data?.[0]);
  if (!row) throw new Error("The change wasn't saved. Check the device_controls update policy.");
  return row;
}

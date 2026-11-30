export const DEVICE_ID = process.env.NEXT_PUBLIC_DEVICE_ID || "room-monitor-01";

/** How often the dashboard re-queries Supabase. The sensor reports every 60 s. */
export const REFRESH_INTERVAL_MS = 60_000;

/** A sensor is "offline" if its last reading is older than this (~3 missed uploads). */
export const OFFLINE_AFTER_MS = 3 * 60_000;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type RangeKey = "1h" | "24h" | "7d";

export const RANGES: Record<
  RangeKey,
  { label: string; ms: number; bucketMs: number; tickMs: number }
> = {
  // bucketMs: charts average readings into buckets of this size (0 = raw points).
  "1h": { label: "1 hour", ms: HOUR, bucketMs: 0, tickMs: 10 * MINUTE },
  "24h": { label: "24 hours", ms: DAY, bucketMs: 5 * MINUTE, tickMs: 4 * HOUR },
  "7d": { label: "7 days", ms: 7 * DAY, bucketMs: 30 * MINUTE, tickMs: DAY },
};

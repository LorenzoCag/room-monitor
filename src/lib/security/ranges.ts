const DAY = 24 * 60 * 60_000;

export type ActivityRangeKey = "today" | "7d" | "30d";

/** `rank` orders ranges by how much history they need (a wider range covers a narrower one). */
export const ACTIVITY_RANGES: Record<ActivityRangeKey, { label: string; rank: number }> = {
  today: { label: "Today", rank: 0 },
  "7d": { label: "7 days", rank: 1 },
  "30d": { label: "30 days", rank: 2 },
};

const ORDER: ActivityRangeKey[] = ["today", "7d", "30d"];

/** The widest of two ranges. */
export const widerRange = (a: ActivityRangeKey, b: ActivityRangeKey) =>
  ACTIVITY_RANGES[a].rank >= ACTIVITY_RANGES[b].rank ? a : b;

/** Smallest range that reaches back to `sinceMs` (capped at 30 days). */
export function rangeCovering(sinceMs: number, nowMs: number): ActivityRangeKey {
  return ORDER.find((key) => activityRangeStart(key, nowMs) <= sinceMs) ?? "30d";
}

/** Start of the range as epoch ms. "Today" starts at local midnight; the others roll. */
export function activityRangeStart(range: ActivityRangeKey, nowMs: number): number {
  switch (range) {
    case "today": {
      const d = new Date(nowMs);
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    }
    case "7d":
      return nowMs - 7 * DAY;
    case "30d":
      return nowMs - 30 * DAY;
  }
}

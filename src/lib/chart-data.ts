import type { Measurement } from "./measurements";

export type ChartPoint = {
  t: number; // epoch ms
  co2: number | null;
  temperature: number | null;
  humidity: number | null;
};

const METRICS = ["co2", "temperature", "humidity"] as const;

/** Convert rows to chart points, averaging into fixed-size time buckets when `bucketMs` > 0. */
export function toChartPoints(rows: Measurement[], bucketMs: number): ChartPoint[] {
  if (bucketMs <= 0) {
    return rows.map((r) => ({
      t: Date.parse(r.created_at),
      co2: r.co2,
      temperature: r.temperature,
      humidity: r.humidity,
    }));
  }

  const buckets = new Map<number, { sum: number[]; count: number[] }>();
  for (const row of rows) {
    const key = Math.floor(Date.parse(row.created_at) / bucketMs) * bucketMs;
    const bucket = buckets.get(key) ?? {
      sum: METRICS.map(() => 0),
      count: METRICS.map(() => 0),
    };
    METRICS.forEach((metric, i) => {
      const value = row[metric];
      if (value !== null && Number.isFinite(value)) {
        bucket.sum[i] += value;
        bucket.count[i] += 1;
      }
    });
    buckets.set(key, bucket);
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([t, { sum, count }]) => {
      const avg = (i: number) => (count[i] ? sum[i] / count[i] : null);
      return { t, co2: avg(0), temperature: avg(1), humidity: avg(2) };
    });
}

/** Evenly spaced axis ticks aligned to local time boundaries. */
export function timeTicks(startMs: number, endMs: number, stepMs: number): number[] {
  const offsetMs = -new Date(startMs).getTimezoneOffset() * 60_000;
  const first = Math.ceil((startMs + offsetMs) / stepMs) * stepMs - offsetMs;
  const ticks: number[] = [];
  for (let t = first; t <= endMs; t += stepMs) ticks.push(t);
  return ticks;
}

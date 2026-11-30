"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RANGES, type RangeKey } from "@/lib/config";
import { timeTicks, type ChartPoint } from "@/lib/chart-data";
import { formatAxisTime, formatDateTime } from "@/lib/format";

type Props = {
  title: string;
  unit: string;
  metric: "co2" | "temperature" | "humidity";
  points: ChartPoint[];
  range: RangeKey;
  /** Right edge of the time axis (epoch ms). */
  endMs: number;
  color: string;
  /** Padding added around the data when computing the Y axis. */
  yPadding: number;
  yClamp?: [number, number];
  decimals?: number;
  /** Extra text shown in the tooltip, e.g. the Fahrenheit value. */
  tooltipExtra?: (value: number) => string;
  references?: { y: number; color: string }[];
};

export function HistoryChart({
  title,
  unit,
  metric,
  points,
  range,
  endMs,
  color,
  yPadding,
  yClamp,
  decimals = 0,
  tooltipExtra,
  references = [],
}: Props) {
  const { ms: spanMs, tickMs } = RANGES[range];
  const startMs = endMs - spanMs;
  const ticks = timeTicks(startMs, endMs, tickMs);
  const hasData = points.some((p) => p[metric] !== null);

  const clamp = (v: number) =>
    yClamp ? Math.min(yClamp[1], Math.max(yClamp[0], v)) : v;
  const fmt = (v: number) => v.toFixed(decimals);

  return (
    <section className="rounded-2xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-neutral-900">
      <h2 className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
        {title} <span className="opacity-70">({unit})</span>
      </h2>

      {!hasData ? (
        <div className="flex h-60 items-center justify-center text-sm text-neutral-500 dark:text-neutral-400">
          No measurements in this period
        </div>
      ) : (
        <div className="mt-4 h-60 w-full text-neutral-500 dark:text-neutral-400">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="currentColor" strokeOpacity={0.15} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={[startMs, endMs]}
                ticks={ticks}
                tickFormatter={(t: number) => formatAxisTime(t, spanMs)}
                stroke="currentColor"
                strokeOpacity={0.4}
                tick={{ fill: "currentColor", fontSize: 12 }}
                tickMargin={6}
              />
              <YAxis
                width={48}
                domain={[
                  (min: number) => clamp(Math.floor(min - yPadding)),
                  (max: number) => clamp(Math.ceil(max + yPadding)),
                ]}
                allowDecimals={false}
                stroke="currentColor"
                strokeOpacity={0.4}
                tick={{ fill: "currentColor", fontSize: 12 }}
              />
              {references.map((ref) => (
                <ReferenceLine
                  key={ref.y}
                  y={ref.y}
                  stroke={ref.color}
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                  ifOverflow="hidden"
                />
              ))}
              <Tooltip
                labelFormatter={(t) => formatDateTime(Number(t))}
                formatter={(value) => {
                  const v = Number(value);
                  const extra = tooltipExtra ? ` (${tooltipExtra(v)})` : "";
                  return [`${fmt(v)} ${unit}${extra}`, title];
                }}
                contentStyle={{
                  borderRadius: 8,
                  border: "1px solid rgba(128,128,128,0.3)",
                  fontSize: 13,
                }}
              />
              <Line
                type="monotone"
                dataKey={metric}
                stroke={color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

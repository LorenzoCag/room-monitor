"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { CO2_THRESHOLDS, getCo2Level } from "@/lib/co2";
import { DEVICE_ID, OFFLINE_AFTER_MS, RANGES, type RangeKey } from "@/lib/config";
import { toChartPoints } from "@/lib/chart-data";
import { celsiusToFahrenheit } from "@/lib/format";
import { useLatestMeasurement } from "@/hooks/use-latest-measurement";
import { useMeasurementHistory } from "@/hooks/use-measurement-history";
import { useNow } from "@/hooks/use-now";
import { HistoryChart } from "./history-chart";
import { MetricCard } from "./metric-card";
import { EmptyPanel, ErrorPanel, WarningBanner } from "./panels";
import { LightingSection } from "./lighting-section";
import { RangeSelector } from "./range-selector";
import { SecuritySection } from "./security-section";
import { StatusBadge } from "./status-badge";

export function Dashboard() {
  const router = useRouter();
  const [range, setRange] = useState<RangeKey>("24h");
  const latest = useLatestMeasurement();
  const history = useMeasurementHistory(range);
  const now = useNow(15_000);

  // Leave the dashboard if the session ends (sign-out in another tab, expiry).
  useEffect(() => {
    const { data } = getSupabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/login");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  const [signingOut, setSigningOut] = useState(false);
  async function signOut() {
    setSigningOut(true);
    await getSupabase().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const points = useMemo(
    () => toChartPoints(history.rows, RANGES[range].bucketMs),
    [history.rows, range],
  );

  const reading = latest.data;
  const lastSeenMs = reading ? Date.parse(reading.created_at) : null;
  const online = lastSeenMs !== null && now - lastSeenMs <= OFFLINE_AFTER_MS;
  const latestLoading = latest.status === "loading";
  const co2Level = reading?.co2 != null ? getCo2Level(reading.co2) : null;
  const noDevice = latest.status === "ready" && reading === null;

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Room Monitor</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">{DEVICE_ID}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <StatusBadge
            lastSeenMs={lastSeenMs}
            online={online}
            nowMs={now}
            loading={latestLoading}
          />
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="rounded-lg border border-black/10 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50 dark:border-white/10 dark:hover:bg-neutral-800"
          >
            {signingOut ? "Signing out…" : "Log out"}
          </button>
        </div>
      </header>

      {latest.status === "error" && (
        <ErrorPanel
          title="Couldn't load the latest measurement"
          message={latest.error ?? "Unknown error"}
          onRetry={latest.refresh}
        />
      )}
      {latest.status === "ready" && latest.error && (
        <WarningBanner>
          Couldn&apos;t refresh the latest data ({latest.error}). Showing the last known values.
        </WarningBanner>
      )}
      {latest.status === "ready" && !online && reading && (
        <WarningBanner>
          The sensor hasn&apos;t reported in over {OFFLINE_AFTER_MS / 60_000} minutes. Values
          below are from its last reading.
        </WarningBanner>
      )}

      {noDevice ? (
        <EmptyPanel title="No measurements yet">
          Nothing was found for device “{DEVICE_ID}”. Check that the sensor is uploading and
          that this account has permission to read its data.
        </EmptyPanel>
      ) : (
        latest.status !== "error" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <MetricCard
              title="Temperature"
              icon="🌡️"
              loading={latestLoading}
              value={reading?.temperature != null ? reading.temperature.toFixed(1) : null}
              unit="°C"
              footer={
                reading?.temperature != null && (
                  <span className="tabular-nums">
                    {celsiusToFahrenheit(reading.temperature).toFixed(1)} °F
                  </span>
                )
              }
            />
            <MetricCard
              title="CO₂"
              icon="💨"
              loading={latestLoading}
              value={reading?.co2 != null ? String(reading.co2) : null}
              unit="ppm"
              valueClassName={co2Level?.text}
              footer={
                co2Level && (
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${co2Level.badge}`}
                  >
                    {co2Level.label} · {co2Level.hint}
                  </span>
                )
              }
            />
            <MetricCard
              title="Humidity"
              icon="💧"
              loading={latestLoading}
              value={reading?.humidity != null ? reading.humidity.toFixed(1) : null}
              unit="%"
            />
          </div>
        )
      )}

      <SecuritySection />

      <LightingSection />

      {!noDevice && latest.status !== "error" && (
        <section className="space-y-4" aria-label="History">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">History</h2>
            <RangeSelector value={range} onChange={setRange} />
          </div>

          {history.status === "error" && (
            <ErrorPanel
              title="Couldn't load history"
              message={history.error ?? "Unknown error"}
              onRetry={history.refresh}
            />
          )}
          {history.status === "ready" && history.error && (
            <WarningBanner>
              Couldn&apos;t refresh history ({history.error}). Showing previously loaded data.
            </WarningBanner>
          )}

          {history.status === "loading" && (
            <div
              className="flex h-64 items-center justify-center rounded-2xl border border-black/10 text-sm text-neutral-500 dark:border-white/10 dark:text-neutral-400"
              aria-busy="true"
            >
              Loading {RANGES[range].label} of history…
            </div>
          )}

          {history.status === "ready" && history.updatedAt !== null && (
            <div className="grid gap-4 lg:grid-cols-2">
              <HistoryChart
                title="CO₂"
                unit="ppm"
                metric="co2"
                points={points}
                range={range}
                endMs={history.updatedAt}
                color="#8b5cf6"
                yPadding={50}
                yClamp={[0, Infinity]}
                references={[
                  { y: CO2_THRESHOLDS.moderate, color: "#eab308" },
                  { y: CO2_THRESHOLDS.poor, color: "#f97316" },
                  { y: CO2_THRESHOLDS.unhealthy, color: "#ef4444" },
                ]}
              />
              <HistoryChart
                title="Temperature"
                unit="°C"
                metric="temperature"
                points={points}
                range={range}
                endMs={history.updatedAt}
                color="#f97316"
                yPadding={1}
                decimals={1}
                tooltipExtra={(c) => `${celsiusToFahrenheit(c).toFixed(1)} °F`}
              />
              <HistoryChart
                title="Humidity"
                unit="%"
                metric="humidity"
                points={points}
                range={range}
                endMs={history.updatedAt}
                color="#0ea5e9"
                yPadding={2}
                yClamp={[0, 100]}
                decimals={1}
              />
            </div>
          )}
        </section>
      )}
    </div>
  );
}

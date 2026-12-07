"use client";

import { useCallback, useRef, useState } from "react";
import { usePolling } from "@/hooks/use-polling";
import { formatDateTime } from "@/lib/format";
import type { SecuritySensor } from "@/lib/security/sensors";
import { getSupabase } from "@/lib/supabase/client";
import { ErrorPanel } from "./panels";

type MotionEvent = { id: number; created_at: string };

export function MotionSensorPanel({
  sensor,
  awaySinceMs,
}: {
  sensor: SecuritySensor;
  awaySinceMs: number;
}) {
  const [events, setEvents] = useState<MotionEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fetching = useRef(false);
  const refresh = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    try {
      const { data, error } = await getSupabase()
        .from(sensor.table)
        .select("id, created_at")
        .eq("device_id", sensor.id)
        .gte("created_at", new Date(awaySinceMs).toISOString())
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(6);
      if (error) throw new Error(error.message);
      setEvents(data);
      setError(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unknown error");
    } finally {
      fetching.current = false;
    }
  }, [sensor.id, sensor.table, awaySinceMs]);

  usePolling(refresh, 10_000);
  const latest = events?.[0];

  return (
    <section
      className="space-y-3 rounded-2xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-neutral-900"
      aria-label={sensor.label}
    >
      <h3 className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
        {sensor.label}
      </h3>
      {error && (
        <ErrorPanel title="Couldn't refresh motion activity" message={error} onRetry={() => void refresh()} />
      )}
      {!events && !error && <p aria-busy="true">Loading motion activity…</p>}
      {events?.length === 0 && !error && <p>No motion recorded since Away mode started.</p>}
      {events && latest && (
        <>
          <p>
            <span className="font-medium">Last motion detected</span>{" · "}
            <time dateTime={latest.created_at}>{formatDateTime(Date.parse(latest.created_at))}</time>
          </p>
          {events.length > 1 && (
            <ul className="space-y-1 text-sm text-neutral-500 dark:text-neutral-400" aria-label="Earlier motion events">
              {events.slice(1).map((event) => (
                <li key={event.id}>
                  <time dateTime={event.created_at}>{formatDateTime(Date.parse(event.created_at))}</time>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

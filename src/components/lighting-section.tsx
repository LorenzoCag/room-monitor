"use client";

import { LIGHT_DEVICE_ID, LIGHT_OFFLINE_AFTER_MS } from "@/lib/lighting";
import { useLightControl } from "@/hooks/use-light-control";
import { useNow } from "@/hooks/use-now";
import { LightingCard } from "./lighting-card";
import { EmptyPanel, ErrorPanel } from "./panels";

/** Smart lighting controls (currently the bedroom LED strip). */
export function LightingSection() {
  const light = useLightControl();
  const now = useNow(5_000);

  const control = light.row;
  const lastSeenMs = control?.last_seen ? Date.parse(control.last_seen) : null;
  // `now` is 0 until mounted, so nothing time-dependent is prerendered.
  const online = now === 0 ? null : lastSeenMs !== null && now - lastSeenMs <= LIGHT_OFFLINE_AFTER_MS;

  return (
    <section className="space-y-4" aria-label="Lighting">
      <h2 className="text-lg font-semibold">Lighting</h2>

      {light.status === "error" && (
        <ErrorPanel
          title="Couldn't load the light's state"
          message={light.syncError ?? "Unknown error"}
          onRetry={() => void light.refresh()}
        />
      )}

      {light.status === "ready" && control === null && (
        <EmptyPanel title="Light not found">
          Nothing was found for device “{LIGHT_DEVICE_ID}”. Check that it exists and that this
          account has permission to read it.
        </EmptyPanel>
      )}

      {(light.status === "loading" || (light.status === "ready" && control !== null)) && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <LightingCard
            title="Bedroom Lights"
            loading={light.status === "loading"}
            control={control}
            online={online}
            nowMs={now}
            saving={light.saving}
            onToggle={(on) => void light.setOn(on)}
            syncError={light.syncError}
            actionError={light.actionError}
          />
        </div>
      )}
    </section>
  );
}

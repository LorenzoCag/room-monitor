import { formatDateTime, formatRelativeTime } from "@/lib/format";
import type { DeviceControl } from "@/lib/lighting";

type Props = {
  title: string;
  loading?: boolean;
  control: DeviceControl | null;
  /** Whether the device has communicated recently; null while unknown. */
  online: boolean | null;
  nowMs: number;
  saving: boolean;
  onToggle: (on: boolean) => void;
  /** The last sync failed; the displayed state may be stale. */
  syncError: string | null;
  /** The last toggle failed and was rolled back. */
  actionError: string | null;
};

function Bulb({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${
        on
          ? "bg-yellow-400/15 text-yellow-400 shadow-[0_0_28px_8px_rgba(250,204,21,0.35)]"
          : "bg-neutral-200/70 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-500"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className={`h-8 w-8 transition-all duration-300 ${
          on ? "drop-shadow-[0_0_6px_rgba(250,204,21,0.9)]" : ""
        }`}
        fill={on ? "currentColor" : "none"}
        fillOpacity={on ? 0.45 : 0}
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
        <path d="M9 18h6" />
        <path d="M10 22h4" />
      </svg>
    </span>
  );
}

function Switch({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label="Bedroom lights"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-9 w-16 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 disabled:opacity-60 dark:focus-visible:outline-white ${
        checked ? "bg-yellow-400" : "bg-neutral-300 dark:bg-neutral-700"
      }`}
    >
      <span
        className={`inline-block h-7 w-7 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-8" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function LightingCard({
  title,
  loading,
  control,
  online,
  nowMs,
  saving,
  onToggle,
  syncError,
  actionError,
}: Props) {
  const desired = control?.desired_state === true;
  const reported = control?.reported_state ?? null;
  // Confirmed by the device, but not yet what was asked for.
  const pending = reported !== null && reported !== desired;
  const lastSeenMs = control?.last_seen ? Date.parse(control.last_seen) : null;

  return (
    <section className="rounded-2xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-neutral-900">
      <header className="flex items-center justify-between gap-3 text-sm font-medium text-neutral-500 dark:text-neutral-400">
        <h2>{title}</h2>
        {!loading && online !== null && (
          <span
            className="inline-flex items-center gap-2 rounded-full border border-black/10 px-2.5 py-1 text-xs dark:border-white/10"
            title={lastSeenMs ? `Last seen ${formatDateTime(lastSeenMs)}` : "Never seen"}
          >
            <span className={`h-2 w-2 rounded-full ${online ? "bg-emerald-500" : "bg-red-500"}`} />
            {online ? "Online" : "Offline"}
          </span>
        )}
      </header>

      {loading ? (
        <div className="mt-4 flex items-center justify-between" aria-busy="true" aria-label={`Loading ${title}`}>
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-800" />
            <div className="h-8 w-16 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-800" />
          </div>
          <div className="h-9 w-16 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-800" />
        </div>
      ) : (
        <>
          <div className="mt-4 flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <Bulb on={reported === true} />
              <div className="min-w-0">
                <p aria-live="polite" className="text-2xl font-semibold">
                  {reported === null ? "Unknown" : reported ? "On" : "Off"}
                </p>
                <p className="min-h-5 text-sm text-neutral-500 dark:text-neutral-400">
                  {(pending || saving) && (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-1.5 w-1.5 animate-pulse rounded-full bg-yellow-500"
                        aria-hidden
                      />
                      {online === false
                        ? "Waiting for device…"
                        : `Turning ${desired ? "on" : "off"}…`}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <Switch checked={desired} disabled={saving} onChange={onToggle} />
          </div>

          <div className="mt-3 space-y-1 text-sm">
            {online === false && (
              <p className="text-neutral-500 dark:text-neutral-400">
                {lastSeenMs
                  ? `Offline · last seen ${formatRelativeTime(lastSeenMs, nowMs)}.`
                  : "Offline · the device has never reported in."}{" "}
                Changes apply when it reconnects.
              </p>
            )}
            {actionError && (
              <p role="alert" className="text-red-600 dark:text-red-400">
                Couldn&apos;t change the light: {actionError}
              </p>
            )}
            {syncError && !actionError && (
              <p role="status" className="text-yellow-700 dark:text-yellow-300">
                Couldn&apos;t sync ({syncError}). Showing the last known state.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

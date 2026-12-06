import type { DeviceControl } from "@/lib/lighting";

type Props = {
  title: string;
  loading?: boolean;
  control: DeviceControl | null;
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
  saving,
  onToggle,
  syncError,
  actionError,
}: Props) {
  // The icon, the label and the switch all show the requested state, so they always agree.
  const on = control?.desired_state === true;

  return (
    <section className="rounded-2xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-neutral-900">
      <header className="flex items-center justify-between gap-3 text-sm font-medium text-neutral-500 dark:text-neutral-400">
        <h2>{title}</h2>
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
              <Bulb on={on} />
              <p aria-live="polite" className="text-2xl font-semibold">
                {on ? "On" : "Off"}
              </p>
            </div>
            <Switch checked={on} disabled={saving} onChange={onToggle} />
          </div>

          <div className="mt-3 space-y-1 text-sm">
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

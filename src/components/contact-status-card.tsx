import { formatDateTime, formatDuration } from "@/lib/format";

type Props = {
  title: string;
  icon: string;
  loading?: boolean;
  /** Latest known state, or null if nothing has been recorded. */
  state: { isOpen: boolean; sinceMs: number } | null;
  nowMs: number;
};

const TONES = {
  open: {
    card: "border-orange-500/40 bg-orange-500/5",
    text: "text-orange-600 dark:text-orange-400",
    dot: "bg-orange-500",
    badge: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  },
  closed: {
    card: "border-emerald-500/40 bg-emerald-500/5",
    text: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
} as const;

/** Prominent open/closed status for a door or window sensor. */
export function ContactStatusCard({ title, icon, loading, state, nowMs }: Props) {
  const tone = state ? TONES[state.isOpen ? "open" : "closed"] : null;
  const shell = "rounded-2xl border p-5 shadow-sm";
  const neutral = "border-black/10 bg-white dark:border-white/10 dark:bg-neutral-900";

  return (
    <section className={`${shell} ${tone && !loading ? tone.card : neutral}`}>
      <header className="flex items-center justify-between text-sm font-medium text-neutral-500 dark:text-neutral-400">
        <h2>{title}</h2>
        <span aria-hidden>{icon}</span>
      </header>

      {loading ? (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label={`Loading ${title}`}>
          <div className="h-10 w-32 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-5 w-40 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-800" />
        </div>
      ) : state && tone ? (
        <>
          <p
            aria-live="polite"
            className={`mt-3 flex items-center gap-3 text-4xl font-semibold ${tone.text}`}
          >
            <span className="relative flex h-3 w-3" aria-hidden>
              {state.isOpen && (
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${tone.dot}`}
                />
              )}
              <span className={`relative inline-flex h-3 w-3 rounded-full ${tone.dot}`} />
            </span>
            {state.isOpen ? "Open" : "Closed"}
          </p>
          <div className="mt-2 space-y-1 text-sm text-neutral-500 dark:text-neutral-400">
            <p>
              <span
                className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${tone.badge}`}
              >
                {state.isOpen ? "Open" : "Closed"} for {formatDuration(nowMs - state.sinceMs)}
              </span>
            </p>
            <p>Last changed {formatDateTime(state.sinceMs)}</p>
          </div>
        </>
      ) : (
        <>
          <p className="mt-3 text-4xl font-semibold">—</p>
          <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">No state recorded yet</p>
        </>
      )}
    </section>
  );
}

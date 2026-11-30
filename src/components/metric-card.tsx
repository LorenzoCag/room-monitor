import type { ReactNode } from "react";

type Props = {
  title: string;
  icon: ReactNode;
  loading?: boolean;
  /** Main reading, e.g. "22.4". Null renders a dash. */
  value: string | null;
  unit: string;
  valueClassName?: string;
  /** Secondary content below the value (e.g. °F, CO₂ level badge). */
  footer?: ReactNode;
};

export function MetricCard({
  title,
  icon,
  loading,
  value,
  unit,
  valueClassName = "",
  footer,
}: Props) {
  return (
    <section className="rounded-2xl border border-black/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-neutral-900">
      <header className="flex items-center justify-between text-sm font-medium text-neutral-500 dark:text-neutral-400">
        <h2>{title}</h2>
        <span aria-hidden>{icon}</span>
      </header>

      {loading ? (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label={`Loading ${title}`}>
          <div className="h-10 w-32 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-5 w-20 animate-pulse rounded-md bg-neutral-200 dark:bg-neutral-800" />
        </div>
      ) : (
        <>
          <p className={`mt-3 text-4xl font-semibold tabular-nums ${valueClassName}`}>
            {value ?? "—"}
            {value !== null && (
              <span className="ml-1 text-lg font-normal text-neutral-500 dark:text-neutral-400">
                {unit}
              </span>
            )}
          </p>
          <div className="mt-2 min-h-6 text-sm text-neutral-500 dark:text-neutral-400">
            {footer}
          </div>
        </>
      )}
    </section>
  );
}

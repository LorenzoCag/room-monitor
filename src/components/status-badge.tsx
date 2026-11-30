import { formatDateTime, formatRelativeTime } from "@/lib/format";

type Props = {
  /** Epoch ms of the last measurement, or null when unknown. */
  lastSeenMs: number | null;
  online: boolean;
  nowMs: number;
  loading: boolean;
};

export function StatusBadge({ lastSeenMs, online, nowMs, loading }: Props) {
  if (loading) {
    return <div className="h-9 w-56 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-800" />;
  }

  const dot = lastSeenMs === null ? "bg-neutral-400" : online ? "bg-emerald-500" : "bg-red-500";
  const label = lastSeenMs === null ? "No data" : online ? "Sensor online" : "Sensor offline";

  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="inline-flex items-center gap-2 rounded-full border border-black/10 px-3 py-1.5 font-medium dark:border-white/10">
        <span className="relative flex h-2.5 w-2.5">
          {online && (
            <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${dot}`} />
          )}
          <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${dot}`} />
        </span>
        {label}
      </span>
      {lastSeenMs !== null && (
        <span
          className="text-neutral-500 dark:text-neutral-400"
          title={formatDateTime(lastSeenMs)}
        >
          Last reading {formatRelativeTime(lastSeenMs, nowMs)}
        </span>
      )}
    </div>
  );
}

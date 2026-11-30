import { RANGES, type RangeKey } from "@/lib/config";

type Props = { value: RangeKey; onChange: (range: RangeKey) => void };

export function RangeSelector({ value, onChange }: Props) {
  return (
    <div
      role="group"
      aria-label="Time range"
      className="inline-flex rounded-lg border border-black/10 p-0.5 dark:border-white/10"
    >
      {(Object.keys(RANGES) as RangeKey[]).map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            value === key
              ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
              : "text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          }`}
        >
          {RANGES[key].label}
        </button>
      ))}
    </div>
  );
}

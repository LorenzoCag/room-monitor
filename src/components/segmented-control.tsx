type Props<K extends string> = {
  value: K;
  onChange: (key: K) => void;
  options: { key: K; label: string }[];
  /** Accessible name of the group. */
  label: string;
  disabled?: boolean;
};

export function SegmentedControl<K extends string>({
  value,
  onChange,
  options,
  label,
  disabled,
}: Props<K>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-lg border border-black/10 p-0.5 dark:border-white/10"
    >
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={value === option.key}
          disabled={disabled}
          onClick={() => onChange(option.key)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-60 ${
            value === option.key
              ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
              : "text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

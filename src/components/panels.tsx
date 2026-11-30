import type { ReactNode } from "react";

export function ErrorPanel({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5 text-sm text-red-700 dark:text-red-300"
    >
      <p className="font-medium">{title}</p>
      <p className="mt-1 break-words opacity-90">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-md border border-red-500/40 px-3 py-1.5 font-medium hover:bg-red-500/10"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function WarningBanner({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="rounded-lg border border-yellow-500/40 bg-yellow-500/10 px-4 py-2 text-sm text-yellow-800 dark:text-yellow-200"
    >
      {children}
    </div>
  );
}

export function EmptyPanel({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-black/20 p-8 text-center dark:border-white/20">
      <p className="font-medium">{title}</p>
      {children && (
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{children}</p>
      )}
    </div>
  );
}

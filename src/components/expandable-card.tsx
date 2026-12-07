"use client";

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

type Props = {
  /** Classes for the card itself (border, background, padding...). */
  className: string;
  ariaLabel?: string;
  /** Always visible; clicking it expands/collapses the card. */
  children: ReactNode;
  /** Revealed when expanded. */
  details: ReactNode;
  /** Renders the summary only, with no expand behavior (e.g. while loading). */
  disabled?: boolean;
};

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`h-5 w-5 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** A card that expands to show more detail when its summary is clicked. */
export function ExpandableCard({ className, ariaLabel, children, details, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const expanded = open && !disabled;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen((v) => !v);
    }
  };

  return (
    <section className={className} aria-label={ariaLabel}>
      <div
        {...(disabled
          ? {}
          : {
              role: "button",
              tabIndex: 0,
              "aria-expanded": expanded,
              "aria-controls": panelId,
              onClick: () => setOpen((v) => !v),
              onKeyDown,
            })}
        className={`relative rounded-lg ${
          disabled
            ? ""
            : "cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-900 dark:focus-visible:outline-white"
        }`}
      >
        {children}
        {!disabled && (
          <span
            aria-hidden
            className="absolute right-0 top-0 text-neutral-400 dark:text-neutral-500"
          >
            <Chevron open={expanded} />
          </span>
        )}
      </div>

      <div
        id={panelId}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
        inert={!expanded}
      >
        <div className="overflow-hidden">
          <div className="mt-4 border-t border-black/10 pt-4 dark:border-white/10">{details}</div>
        </div>
      </div>
    </section>
  );
}

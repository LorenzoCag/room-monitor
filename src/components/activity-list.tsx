"use client";

import { useState } from "react";
import { formatDayHeading, formatDuration, formatTimeOfDay } from "@/lib/format";
import type { Transition } from "@/lib/security/contact-activity";

const PAGE = 8;

type Props = {
  /** Newest first. */
  items: Transition[];
  nowMs: number;
};

/** Chronological (newest first) list of open/close events, grouped by local day. */
export function ActivityList({ items, nowMs }: Props) {
  const [visible, setVisible] = useState(PAGE);
  const shown = items.slice(0, visible);

  const groups: { heading: string; items: Transition[] }[] = [];
  for (const item of shown) {
    const heading = formatDayHeading(item.atMs, nowMs);
    const group = groups.at(-1);
    if (group && group.heading === heading) group.items.push(item);
    else groups.push({ heading, items: [item] });
  }

  return (
    <div>
      <ol className="space-y-3">
        {groups.map((group) => (
          <li key={group.heading}>
            <h3 className="text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              {group.heading}
            </h3>
            <ul className="mt-1 divide-y divide-black/5 dark:divide-white/10">
              {group.items.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-1.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        t.isOpen ? "bg-orange-500" : "bg-emerald-500"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{t.isOpen ? "Opened" : "Closed"}</p>
                      {!t.isOpen && t.previousMs !== null && (
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          Was open for {formatDuration(t.previousMs)}
                        </p>
                      )}
                    </div>
                  </div>
                  <time
                    dateTime={new Date(t.atMs).toISOString()}
                    className="shrink-0 text-sm tabular-nums text-neutral-500 dark:text-neutral-400"
                  >
                    {formatTimeOfDay(t.atMs)}
                  </time>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      {items.length > visible && (
        <button
          type="button"
          onClick={() => setVisible((v) => v + PAGE)}
          className="mt-3 w-full rounded-lg border border-black/10 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100 dark:border-white/10 dark:hover:bg-neutral-800"
        >
          Show more ({items.length - visible} older)
        </button>
      )}
    </div>
  );
}

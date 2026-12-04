import { mergeEvents, type ContactEvent } from "./contact-events";

/** A real change of state (consecutive reports of the same state are collapsed). */
export type Transition = {
  id: number;
  atMs: number;
  isOpen: boolean;
  /** How long the sensor was in the previous state, or null if unknown. */
  previousMs: number | null;
};

/**
 * Turns raw events into state changes. `baseline` is the last event before the
 * loaded window; it establishes the state the window started in.
 */
export function toTransitions(events: ContactEvent[], baseline: ContactEvent | null): Transition[] {
  const all = mergeEvents(baseline ? [baseline] : [], events);
  const out: Transition[] = [];
  for (const event of all) {
    const prev = out.at(-1);
    if (prev && prev.isOpen === event.is_open) continue;
    const atMs = Date.parse(event.created_at);
    out.push({
      id: event.id,
      atMs,
      isOpen: event.is_open,
      previousMs: prev ? Math.max(0, atMs - prev.atMs) : null,
    });
  }
  return out;
}

/** Total time spent open within [fromMs, toMs]. Time before the first known event is not counted. */
function openMsBetween(transitions: Transition[], fromMs: number, toMs: number): number {
  let total = 0;
  transitions.forEach((t, i) => {
    if (!t.isOpen) return;
    const end = i + 1 < transitions.length ? transitions[i + 1].atMs : toMs;
    const overlap = Math.min(end, toMs) - Math.max(t.atMs, fromMs);
    if (overlap > 0) total += overlap;
  });
  return total;
}

const countOpenings = (transitions: Transition[], fromMs: number, toMs: number) =>
  transitions.filter((t) => t.isOpen && t.atMs >= fromMs && t.atMs <= toMs).length;

export type ActivitySummary = {
  /** Latest known state and when it began; null if no events were ever recorded. */
  current: { isOpen: boolean; sinceMs: number } | null;
  today: { openings: number; openMs: number };
  /** Changes within the selected range, newest first. */
  feed: Transition[];
  rangeOpenings: number;
  /** Openings since the user left (Away mode only). */
  sinceAway: { openings: number; lastOpenedMs: number | null } | null;
};

export function summarize(
  transitions: Transition[],
  {
    nowMs,
    rangeStartMs,
    todayStartMs,
    awaySinceMs,
  }: { nowMs: number; rangeStartMs: number; todayStartMs: number; awaySinceMs?: number },
): ActivitySummary {
  const last = transitions.at(-1);
  const awayOpenings =
    awaySinceMs === undefined
      ? null
      : transitions.filter((t) => t.isOpen && t.atMs >= awaySinceMs && t.atMs <= nowMs);
  return {
    current: last ? { isOpen: last.isOpen, sinceMs: last.atMs } : null,
    today: {
      openings: countOpenings(transitions, todayStartMs, nowMs),
      openMs: openMsBetween(transitions, todayStartMs, nowMs),
    },
    feed: transitions.filter((t) => t.atMs >= rangeStartMs).reverse(),
    rangeOpenings: countOpenings(transitions, rangeStartMs, nowMs),
    sinceAway: awayOpenings && {
      openings: awayOpenings.length,
      lastOpenedMs: awayOpenings.at(-1)?.atMs ?? null,
    },
  };
}

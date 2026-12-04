import { getSupabase } from "@/lib/supabase/client";
import type { SecuritySensor } from "./sensors";

/** A state report from an open/closed (contact) sensor such as a door or window. */
export type ContactEvent = {
  id: number;
  created_at: string;
  device_id: string;
  /** true = open, false = closed */
  is_open: boolean;
};

const COLUMNS = "id, created_at, device_id, is_open";

// PostgREST returns at most 1000 rows per request by default.
const PAGE_SIZE = 1000;

/** Validates a row coming from Realtime (untyped) or the API. */
export function parseContactEvent(raw: unknown): ContactEvent | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const id = Number(r.id);
  if (
    !Number.isFinite(id) ||
    typeof r.created_at !== "string" ||
    !Number.isFinite(Date.parse(r.created_at)) ||
    typeof r.device_id !== "string" ||
    typeof r.is_open !== "boolean"
  ) {
    return null;
  }
  return { id, created_at: r.created_at, device_id: r.device_id, is_open: r.is_open };
}

/**
 * All events after (or at, when `inclusive`) `sinceIso`, oldest first, paginated.
 */
export async function fetchEventsSince(
  sensor: SecuritySensor,
  sinceIso: string,
  inclusive: boolean,
): Promise<ContactEvent[]> {
  const supabase = getSupabase();
  const rows: ContactEvent[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const query = supabase.from(sensor.table).select(COLUMNS).eq("device_id", sensor.id);
    const { data, error } = await (
      inclusive ? query.gte("created_at", sinceIso) : query.gt("created_at", sinceIso)
    )
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(error.message);
    const page = (data ?? [])
      .map(parseContactEvent)
      .filter((e): e is ContactEvent => e !== null);
    rows.push(...page);
    if ((data?.length ?? 0) < PAGE_SIZE) break;
  }
  return rows;
}

/** The newest event strictly before `beforeIso`: the state the window started in. */
export async function fetchLastEventBefore(
  sensor: SecuritySensor,
  beforeIso: string,
): Promise<ContactEvent | null> {
  const { data, error } = await getSupabase()
    .from(sensor.table)
    .select(COLUMNS)
    .eq("device_id", sensor.id)
    .lt("created_at", beforeIso)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return parseContactEvent(data?.[0]);
}

/** Merge events (deduped by id), oldest first. */
export function mergeEvents(existing: ContactEvent[], incoming: ContactEvent[]): ContactEvent[] {
  const byId = new Map<number, ContactEvent>();
  for (const e of existing) byId.set(e.id, e);
  for (const e of incoming) byId.set(e.id, e);
  return [...byId.values()].sort(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id,
  );
}

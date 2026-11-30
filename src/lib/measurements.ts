import { getSupabase } from "./supabase/client";
import { DEVICE_ID } from "./config";

export type Measurement = {
  id: number;
  created_at: string;
  co2: number | null;
  temperature: number | null;
  humidity: number | null;
};

const COLUMNS = "id, created_at, co2, temperature, humidity";

// Supabase/PostgREST returns at most 1000 rows per request by default, so
// larger result sets are fetched page by page.
const PAGE_SIZE = 1000;

/** Most recent measurement for the device, or null if there are none. */
export async function fetchLatestMeasurement(): Promise<Measurement | null> {
  const { data, error } = await getSupabase()
    .from("measurements")
    .select(COLUMNS)
    .eq("device_id", DEVICE_ID)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0] as Measurement | undefined) ?? null;
}

/**
 * All measurements after `sinceIso`, oldest first, fetched with pagination.
 * `inclusive` controls whether a row exactly at `sinceIso` is returned.
 */
export async function fetchMeasurementsSince(
  sinceIso: string,
  inclusive: boolean,
): Promise<Measurement[]> {
  const supabase = getSupabase();
  const rows: Measurement[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const query = supabase
      .from("measurements")
      .select(COLUMNS)
      .eq("device_id", DEVICE_ID);
    const { data, error } = await (
      inclusive ? query.gte("created_at", sinceIso) : query.gt("created_at", sinceIso)
    )
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(error.message);
    const page = (data ?? []) as Measurement[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

/** Merge new rows into existing ones (deduped by id) and drop rows before `windowStartMs`. */
export function mergeMeasurements(
  existing: Measurement[],
  incoming: Measurement[],
  windowStartMs: number,
): Measurement[] {
  const byId = new Map<number, Measurement>();
  for (const row of existing) byId.set(row.id, row);
  for (const row of incoming) byId.set(row.id, row);
  return [...byId.values()]
    .filter((row) => Date.parse(row.created_at) >= windowStartMs)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
}

import { getSupabase } from "@/lib/supabase/client";

/** Home/away mode, stored in the single-row `public.home_mode` table. */
export type HomeMode = {
  away: boolean;
  /** When the mode last changed (set by the database). */
  changedAtMs: number;
};

const COLUMNS = "away, changed_at";

function parse(row: unknown): HomeMode | null {
  if (typeof row !== "object" || row === null) return null;
  const r = row as Record<string, unknown>;
  const changedAtMs = typeof r.changed_at === "string" ? Date.parse(r.changed_at) : NaN;
  if (typeof r.away !== "boolean" || !Number.isFinite(changedAtMs)) return null;
  return { away: r.away, changedAtMs };
}

export async function fetchHomeMode(): Promise<HomeMode> {
  const { data, error } = await getSupabase()
    .from("home_mode")
    .select(COLUMNS)
    .eq("id", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const mode = parse(data);
  if (!mode) {
    throw new Error("Home mode isn't set up yet. Run supabase/home-mode.sql in Supabase.");
  }
  return mode;
}

export async function updateHomeMode(away: boolean): Promise<HomeMode> {
  const { data, error } = await getSupabase()
    .from("home_mode")
    .update({ away })
    .eq("id", true)
    .select(COLUMNS);
  if (error) throw new Error(error.message);
  // RLS silently filters out rows the user may not update.
  const mode = parse(data?.[0]);
  if (!mode) throw new Error("The change wasn't saved. Check the home_mode update policy.");
  return mode;
}

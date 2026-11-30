import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

let client: SupabaseClient | undefined;

/** Browser Supabase client (publishable key + the signed-in user's session). */
export function getSupabase(): SupabaseClient {
  if (!client) {
    const { url, publishableKey } = getSupabaseEnv();
    client = createBrowserClient(url, publishableKey);
  }
  return client;
}

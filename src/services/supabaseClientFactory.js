import { createClient } from "@supabase/supabase-js";

let client = null;

export function getSupabaseClient(config) {
  if (client) return client;

  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    throw new Error("Supabase URL or anon key missing");
  }

  client = createClient(config.supabaseUrl, config.supabaseAnonKey);
  return client;
}

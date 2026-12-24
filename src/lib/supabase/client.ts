import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { chunkedStore } from './chunkedStore';

/** The public address and public ("anon") key. The service-role key must never be in the app. */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;

/** Null when this build has no server configured; the app then works as a guest-only app. */
export function getSupabase(): SupabaseClient | null {
  if (!url || !anonKey) return null;
  client ??= createClient(url, anonKey, {
    auth: { storage: chunkedStore, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  return client;
}

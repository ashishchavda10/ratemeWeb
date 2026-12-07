import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Browser client. Uses the public anon key; Row Level Security in the database protects the data.
 *  Never use the service-role key here. */
export function supabase(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Supabase keys are missing. Add them to .env.local and restart `npm run dev`.");
    client = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  }
  return client;
}

export const PHOTO_BUCKET = "photos";

export function photoUrl(path: string | null): string | null {
  if (!path) return null;
  return supabase().storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

// Supabase connection.
//
// With VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set (see .env.example) the app
// talks to the real database. Without them it runs in DEMO mode on sample data held
// in the browser, so the site can still be previewed. The demo code is loaded only
// in demo mode and is not part of a production build that has keys.
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const DEMO = !(url && key);

export const sb = DEMO
  ? (await import("../demo/index.js")).sb
  : createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });

/** Await a Supabase query and return its data, or throw its error. */
export async function unwrap(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

export const errorMessage = (e) => e?.message || String(e);

/** Public URL of a file in a public bucket (kedai, awam). */
export function publicUrl(bucket, path) {
  if (!path) return "";
  if (DEMO) return "";
  return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** Short-lived link to a file in the private "bukti" bucket. */
export async function signedUrl(path, seconds = 3600) {
  if (!path) return "";
  const { data, error } = await sb.storage.from("bukti").createSignedUrl(path, seconds);
  return error ? "" : data.signedUrl;
}

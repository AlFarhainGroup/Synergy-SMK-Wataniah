// Supabase connection.
//
// With VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set (see .env.example) the app
// talks to the real database. Without them it runs in DEMO mode on sample data held
// in the browser, so the site can still be previewed. The demo code is loaded only
// in demo mode and is not part of a production build that has keys.
import { createClient } from "@supabase/supabase-js";

// What an e-mail link (invite, password reset) brought in the address, read before the
// Supabase client consumes it: { type: "invite" | "recovery" | ..., error: "..." }.
export const AUTH_LINK = (() => {
  const h = typeof location === "undefined" ? "" : location.hash.slice(1);
  if (!/access_token|error_description|error_code/.test(h)) return {};
  const p = new URLSearchParams(h);
  return { type: p.get("type") || "", error: p.get("error_code") || p.get("error") || "", message: p.get("error_description") || "" };
})();

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const DEMO = !(url && key);

export const sb = DEMO
  ? (await import("../demo/index.js")).sb
  : createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });

const OFFLINE = "Tiada sambungan internet. Cuba lagi apabila anda kembali dalam talian.";
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
// A request that never reached the server: show the offline banner and a plain message.
function networkError(message) {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("sinergy:offline"));
  return new Error(offline() || /fetch|network|load failed/i.test(message) ? OFFLINE : message);
}

/** Await a Supabase query and return its data, or throw its error. */
export async function unwrap(query) {
  let res;
  try {
    res = await query;
  } catch (e) {
    throw networkError(e.message);
  }
  const { data, error } = res;
  if (error) throw /failed to fetch|networkerror|network request failed|load failed/i.test(error.message) ? networkError(error.message) : new Error(error.message);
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

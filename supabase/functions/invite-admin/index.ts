// Edge Function: invite a new admin and give them roles in one step.
// Called from Pengguna & peranan with the signed-in superadmin's token. See core.ts.
import { HttpError, inviteAdmin } from "./core.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*", // the caller's bearer token is the credential, not cookies
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const env = {
      url: Deno.env.get("SUPABASE_URL") || "",
      anonKey: Deno.env.get("SUPABASE_ANON_KEY") || "",
      serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    };
    const out = await inviteAdmin(env, fetch, req.headers.get("authorization"), req.headers.get("origin"), body);
    return json(out);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status >= 500) console.error(e);
    return json({ error: e instanceof Error ? e.message : "Ralat." }, status);
  }
});

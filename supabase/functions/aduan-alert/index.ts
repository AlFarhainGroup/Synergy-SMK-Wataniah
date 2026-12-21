// SINERGY PIBG · Edge Function `aduan-alert` (PRD ADU-07)
// Called every 2 minutes by pg_cron (supabase/alerts_schedule.sql). Sends WhatsApp
// template messages for urgent, Red and overdue aduan through the Meta WhatsApp
// Business Cloud API. Deploy with:  supabase functions deploy aduan-alert --no-verify-jwt
// The function checks its own secret (ALERT_SECRET) instead of a user JWT.
//
// POST {}                          -> process due alerts
// POST {"test_to": "0123456789"}   -> send one sample message (no data touched)

import { readEnv, runAlerts, safeEqual, sendTest } from "./core.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const secret = Deno.env.get("ALERT_SECRET") || "";
  if (secret.length < 24 || !safeEqual(req.headers.get("authorization") || "", `Bearer ${secret}`)) {
    return json({ error: "Unauthorized" }, 401);
  }

  try {
    const env = readEnv((k) => Deno.env.get(k));
    const body = await req.json().catch(() => ({}));
    if (typeof body?.test_to === "string") {
      const error = await sendTest(fetch, env, body.test_to);
      return json(error ? { ok: false, error } : { ok: true }, error ? 502 : 200);
    }
    const result = await runAlerts(fetch, env, (m) => console.log(m));
    return json({ ok: true, ...result });
  } catch (e) {
    console.error("aduan-alert:", (e as Error).message);
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});

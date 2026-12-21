// SINERGY PIBG · aduan-alert core logic (PRD ADU-07).
// Plain TypeScript with no Deno or npm imports, so it can be unit-tested with Node
// (supabase/tests/alerts.test.mjs) and run unchanged in the Supabase Edge Runtime.

export type Env = {
  supabaseUrl: string;
  serviceKey: string;
  whatsappToken: string; // empty = dry run (nothing is sent, alerts are logged as 'ujian')
  phoneNumberId: string;
  apiVersion: string; // e.g. v23.0
  template: string; // approved template name, e.g. aduan_makluman
  lang: string; // template language code, e.g. ms
  adminUrl: string; // e.g. https://sinergy-pibg.vercel.app/#admin/aduan
};

export type Alert = {
  alert_id: string;
  complaint_id: string;
  ref_code: string;
  category: string;
  priority: string | null;
  kind: "segera" | "merah" | "lewat";
  due_at: string | null;
  phones: string[];
};

type Fetch = typeof fetch;

export const CATEGORY: Record<string, string> = {
  keselamatan: "Keselamatan",
  kebajikan: "Kebajikan",
  disiplin: "Disiplin",
  emosi: "Emosi / mental",
  asrama: "Asrama",
  fasiliti: "Fasiliti",
  akademik: "Akademik",
  lain: "Lain-lain",
};

export const KIND: Record<string, string> = {
  segera: "SEGERA, belum disaring",
  merah: "keutamaan MERAH",
  lewat: "LEWAT tempoh respons",
};

export function readEnv(get: (name: string) => string | undefined): Env {
  const env = {
    supabaseUrl: (get("SUPABASE_URL") || "").replace(/\/+$/, ""),
    serviceKey: get("SUPABASE_SERVICE_ROLE_KEY") || "",
    whatsappToken: get("WHATSAPP_TOKEN") || "",
    phoneNumberId: get("WHATSAPP_PHONE_NUMBER_ID") || "",
    apiVersion: get("WHATSAPP_API_VERSION") || "v23.0",
    template: get("WHATSAPP_TEMPLATE") || "aduan_makluman",
    lang: get("WHATSAPP_LANG") || "ms",
    adminUrl: get("ADMIN_URL") || "",
  };
  if (!env.supabaseUrl || !env.serviceKey) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing");
  if (env.whatsappToken && !env.phoneNumberId) throw new Error("WHATSAPP_PHONE_NUMBER_ID missing");
  return env;
}

// Compares the Authorization header with the expected value in constant time.
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// "21/12/2026, 3:15 PTG" in Malaysia time.
export function formatDeadline(iso: string | null): string {
  if (!iso) return "belum ditetapkan";
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kuala_Lumpur", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true,
  }).formatToParts(d);
  const p = (t: string) => parts.find((x) => x.type === t)?.value || "";
  const ampm = p("dayPeriod").toLowerCase().startsWith("a") ? "PG" : "PTG";
  return `${p("day")}/${p("month")}/${p("year")}, ${p("hour")}:${p("minute")} ${ampm}`;
}

// The five template variables, in order. Nothing from the complaint text or the reporter.
export function templateParams(a: Pick<Alert, "ref_code" | "category" | "kind" | "due_at">, env: Env): string[] {
  return [
    a.ref_code,
    KIND[a.kind] || a.kind,
    CATEGORY[a.category] || a.category,
    formatDeadline(a.due_at),
    env.adminUrl || "panel pentadbir SINERGY",
  ];
}

export function messageBody(to: string, params: string[], env: Env) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: {
      name: env.template,
      language: { code: env.lang },
      components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
    },
  };
}

async function rpc(f: Fetch, env: Env, name: string, args: Record<string, unknown>) {
  const headers: Record<string, string> = { apikey: env.serviceKey, "Content-Type": "application/json" };
  // Legacy service_role keys are JWTs and go in Authorization too; new sb_secret_ keys must not.
  if (env.serviceKey.startsWith("eyJ")) headers.Authorization = `Bearer ${env.serviceKey}`;
  const res = await f(`${env.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST", headers, body: JSON.stringify(args), signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

// Sends one template message. Returns null on success or a short error (never the number).
export async function sendWhatsApp(f: Fetch, env: Env, to: string, params: string[]): Promise<string | null> {
  try {
    const res = await f(`https://graph.facebook.com/${env.apiVersion}/${env.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.whatsappToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(messageBody(to, params, env)),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return null;
    let detail = "";
    try {
      const j = await res.json();
      detail = [j?.error?.code, j?.error?.message].filter(Boolean).join(" ");
    } catch { /* not JSON */ }
    return `HTTP ${res.status}${detail ? ": " + detail : ""}`.replaceAll(to, "…").slice(0, 300);
  } catch (e) {
    return `Rangkaian: ${(e as Error).message}`.slice(0, 300);
  }
}

export type RunResult = { claimed: number; sent: number; failed: number; dryRun: boolean };

export async function runAlerts(f: Fetch, env: Env, log: (msg: string) => void = () => {}): Promise<RunResult> {
  const dryRun = !env.whatsappToken;
  const alerts: Alert[] = (await rpc(f, env, "claim_aduan_alerts", { p_limit: 25 })) || [];
  const total = { claimed: alerts.length, sent: 0, failed: 0, dryRun };
  for (const a of alerts) {
    const params = templateParams(a, env);
    let sent = 0, failed = 0, error: string | null = null;
    if (dryRun) {
      log(`[dry-run] ${a.ref_code} ${a.kind} -> ${a.phones.length} penerima`);
    } else {
      for (const to of a.phones) {
        const err = await sendWhatsApp(f, env, to, params);
        if (err) { failed++; error ??= err; } else sent++;
      }
      log(`${a.ref_code} ${a.kind}: ${sent} dihantar, ${failed} gagal${error ? " (" + error + ")" : ""}`);
    }
    total.sent += sent;
    total.failed += failed;
    await rpc(f, env, "finish_aduan_alert", {
      p_alert_id: a.alert_id, p_sent: sent, p_failed: failed, p_error: error, p_dry_run: dryRun,
    });
  }
  return total;
}

// One sample message to check the token, phone number ID and template. Touches no data.
export async function sendTest(f: Fetch, env: Env, to: string): Promise<string | null> {
  const phone = to.replace(/\D/g, "").replace(/^0/, "60");
  if (!/^[1-9]\d{9,14}$/.test(phone)) return "Nombor ujian tidak sah";
  if (!env.whatsappToken) return "WHATSAPP_TOKEN belum ditetapkan";
  const params = templateParams({ ref_code: "ADN-UJIAN", category: "lain", kind: "segera",
    due_at: new Date(Date.now() + 2 * 3600e3).toISOString() }, env);
  return sendWhatsApp(f, env, phone, params);
}

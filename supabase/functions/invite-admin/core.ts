// Invite a new admin by e-mail and give them roles, in one step (Pengguna & peranan).
//
// Security:
// - The caller must be a superadmin. This is asked of the database with the caller's own
//   token (public.has_role), so the usual rules apply, including two-step sign-in (ADM-06).
// - Only the invite itself uses the service-role key, which stays on the server.
// - The roles are then saved by public.grant_admin, again with the caller's token, so the
//   database checks the superadmin rule a second time.
// Plain fetch (no SDK) so this file can be unit-tested in Node.

export const ROLES = ["superadmin", "ydp", "bendahari", "setiausaha", "pic", "pengetua", "aduan_penyaring", "aduan_identiti", "kedai"];
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;

export type Env = { url: string; anonKey: string; serviceKey: string };
export type Input = { email?: unknown; full_name?: unknown; roles?: unknown };
type Fetch = typeof fetch;

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function validate(body: Input) {
  const email = String(body.email ?? "").trim().toLowerCase();
  const fullName = String(body.full_name ?? "").trim().replace(/\s+/g, " ");
  const roles = Array.isArray(body.roles) ? [...new Set(body.roles.map(String))] : [];
  if (!EMAIL.test(email)) throw new HttpError(400, "E-mel tidak sah.");
  if (fullName.length < 2 || fullName.length > 120) throw new HttpError(400, "Nama penuh mesti 2 hingga 120 aksara.");
  if (!roles.length) throw new HttpError(400, "Pilih sekurang-kurangnya satu peranan.");
  if (roles.some((r) => !ROLES.includes(r))) throw new HttpError(400, "Peranan tidak sah.");
  return { email, fullName, roles };
}

/** Only https origins (or localhost for testing) are passed on as the link destination. */
export function redirectFor(origin: string | null) {
  if (!origin) return "";
  return /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin) ? origin + "/" : "";
}

async function rpc(env: Env, f: Fetch, token: string, name: string, args: unknown) {
  const r = await f(`${env.url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: env.anonKey, Authorization: token, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new HttpError(r.status === 401 ? 401 : 400, data?.message || "Ralat pangkalan data.");
  return data;
}

export async function inviteAdmin(env: Env, f: Fetch, authHeader: string | null, origin: string | null, body: Input) {
  if (!env.url || !env.anonKey || !env.serviceKey) throw new HttpError(500, "Fungsi belum dikonfigurasi.");
  if (!authHeader || !/^Bearer\s+\S+$/.test(authHeader)) throw new HttpError(401, "Sila log masuk.");
  const input = validate(body);

  // 1. Caller must be a superadmin (with the code step done, if they turned it on).
  const isSuper = await rpc(env, f, authHeader, "has_role", { wanted: ["superadmin"] });
  if (isSuper !== true) throw new HttpError(403, "Hanya superadmin boleh menjemput pentadbir.");

  // 2. Send the invite e-mail. An account that already exists is fine: just give the roles.
  const redirect = redirectFor(origin);
  const r = await f(`${env.url}/auth/v1/invite${redirect ? "?redirect_to=" + encodeURIComponent(redirect) : ""}`, {
    method: "POST",
    headers: { apikey: env.serviceKey, Authorization: `Bearer ${env.serviceKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email: input.email, data: { full_name: input.fullName } }),
  });
  let status: "invited" | "existing" = "invited";
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    const code = e.error_code || e.code || "";
    if (code === "email_exists" || r.status === 422 && /already|registered|exists/i.test(e.msg || e.message || "")) status = "existing";
    else if (code === "email_address_not_authorized" || /not authorized/i.test(e.msg || e.message || ""))
      throw new HttpError(
        502,
        "E-mel tidak dihantar: perkhidmatan e-mel asas Supabase hanya menghantar kepada ahli pasukan projek. Tetapkan SMTP sendiri di Supabase (Authentication › Emails › SMTP Settings), kemudian cuba lagi.",
      );
    else if (r.status === 429 || code === "over_email_send_rate_limit")
      throw new HttpError(429, "Had penghantaran e-mel dicapai. Cuba lagi selepas sejam.");
    else throw new HttpError(502, "Jemputan tidak dapat dihantar: " + (e.msg || e.message || r.status));
  }

  // 3. Give the roles, as the superadmin (the database checks again).
  try {
    await rpc(env, f, authHeader, "grant_admin", { p_email: input.email, p_full_name: input.fullName, p_roles: input.roles });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new HttpError(400, status === "invited" ? `Jemputan dihantar, tetapi peranan belum disimpan: ${msg} Cuba simpan semula.` : msg);
  }
  return { status, email: input.email };
}

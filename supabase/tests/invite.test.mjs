// Unit tests for the invite-admin Edge Function logic, against a fake Supabase.
// Run: node tests/invite.test.mjs   (Node 22.6+ strips the TypeScript types)
import { HttpError, inviteAdmin, redirectFor, validate } from "../functions/invite-admin/core.ts";

let pass = 0, fail = 0;
const ok = async (name, fn) => {
  try { await fn(); pass++; console.log("  ok  ", name); }
  catch (e) { fail++; console.log("  FAIL", name, "->", e.message); }
};
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const rejects = async (name, fn, status, re) => ok(name, async () => {
  try { await fn(); } catch (e) {
    if (!(e instanceof HttpError)) throw new Error("not an HttpError: " + e.message);
    if (status && e.status !== status) throw new Error(`status ${e.status}, want ${status}: ${e.message}`);
    if (re && !re.test(e.message)) throw new Error("wrong message: " + e.message);
    return;
  }
  throw new Error("expected an error");
});

const env = { url: "https://x.supabase.co", anonKey: "anon", serviceKey: "service-secret" };
const SUPER = "Bearer super-token", YDP = "Bearer ydp-token";
const body = { email: "  Cikgu.Ali@Gmail.com ", full_name: "Cikgu  Ali", roles: ["pic", "pic"] };

/** Fake Supabase: records calls; `invite` decides the invite response. */
function fake({ invite = { status: 200, body: { id: "u1" } }, grant = { status: 200, body: null } } = {}) {
  const calls = [];
  const f = async (url, init) => {
    const u = new URL(url);
    const auth = init.headers.Authorization;
    calls.push({ path: u.pathname, auth, apikey: init.headers.apikey, body: JSON.parse(init.body), redirect: u.searchParams.get("redirect_to") });
    const res = (status, b) => ({ ok: status < 300, status, text: async () => (b == null ? "" : JSON.stringify(b)), json: async () => b });
    if (u.pathname === "/rest/v1/rpc/has_role") return res(200, auth === SUPER);
    if (u.pathname === "/auth/v1/invite") return res(invite.status, invite.body);
    if (u.pathname === "/rest/v1/rpc/grant_admin") return res(grant.status, grant.body);
    return res(404, { message: "not found" });
  };
  return { f, calls };
}

console.log("validation");
await ok("email trimmed and lower-cased, name spaces collapsed, roles de-duplicated", async () =>
  eq(validate(body), { email: "cikgu.ali@gmail.com", fullName: "Cikgu Ali", roles: ["pic"] }));
await rejects("bad e-mail", async () => validate({ ...body, email: "not-an-email" }), 400, /E-mel/);
await rejects("name too short", async () => validate({ ...body, full_name: "A" }), 400, /Nama/);
await rejects("no roles", async () => validate({ ...body, roles: [] }), 400, /peranan/);
await rejects("unknown role", async () => validate({ ...body, roles: ["pic", "owner"] }), 400, /tidak sah/);
await ok("redirect only for https or localhost", async () => {
  eq(redirectFor("https://synergy-smk-wataniah.vercel.app"), "https://synergy-smk-wataniah.vercel.app/");
  eq(redirectFor("http://localhost:5173"), "http://localhost:5173/");
  eq(redirectFor("http://evil.example"), "");
  eq(redirectFor("javascript:alert(1)"), "");
  eq(redirectFor(null), "");
});

console.log("\nauthorisation");
await rejects("not signed in", async () => inviteAdmin(env, fake().f, null, null, body), 401);
await ok("non-superadmin refused before any invite is sent", async () => {
  const { f, calls } = fake();
  await inviteAdmin(env, f, YDP, null, body).then(() => { throw new Error("allowed"); }, (e) => eq(e.status, 403));
  eq(calls.map((c) => c.path), ["/rest/v1/rpc/has_role"]);
});
await rejects("missing configuration", async () => inviteAdmin({ ...env, serviceKey: "" }, fake().f, SUPER, null, body), 500);

console.log("\ninvite");
await ok("superadmin: has_role, invite, grant_admin in that order", async () => {
  const { f, calls } = fake();
  eq(await inviteAdmin(env, f, SUPER, "https://synergy-smk-wataniah.vercel.app", body), { status: "invited", email: "cikgu.ali@gmail.com" });
  eq(calls.map((c) => c.path), ["/rest/v1/rpc/has_role", "/auth/v1/invite", "/rest/v1/rpc/grant_admin"]);
  eq(calls[0].body, { wanted: ["superadmin"] });
  eq(calls[1].body, { email: "cikgu.ali@gmail.com", data: { full_name: "Cikgu Ali" } });
  eq(calls[1].redirect, "https://synergy-smk-wataniah.vercel.app/");
  eq(calls[2].body, { p_email: "cikgu.ali@gmail.com", p_full_name: "Cikgu Ali", p_roles: ["pic"] });
});
await ok("service key used only for the invite; database calls use the caller's token", async () => {
  const { f, calls } = fake();
  await inviteAdmin(env, f, SUPER, null, body);
  eq(calls[0].auth, SUPER); eq(calls[0].apikey, "anon");
  eq(calls[1].auth, "Bearer service-secret");
  eq(calls[2].auth, SUPER); eq(calls[2].apikey, "anon");
});
await ok("existing account: no error, roles still given", async () => {
  const { f, calls } = fake({ invite: { status: 422, body: { error_code: "email_exists", msg: "A user with this email address has already been registered" } } });
  eq(await inviteAdmin(env, f, SUPER, null, body), { status: "existing", email: "cikgu.ali@gmail.com" });
  eq(calls.at(-1).path, "/rest/v1/rpc/grant_admin");
});
await rejects("e-mail rate limit explained", async () => inviteAdmin(env, fake({ invite: { status: 429, body: { error_code: "over_email_send_rate_limit" } } }).f, SUPER, null, body), 429, /sejam/);
await rejects("default Supabase e-mail cannot reach outsiders: explains SMTP", async () => inviteAdmin(env, fake({ invite: { status: 400, body: { error_code: "email_address_not_authorized", msg: "Email address \"x@y.com\" not authorized" } } }).f, SUPER, null, body), 502, /SMTP/);
await rejects("other invite failure reported, roles not saved", async () => inviteAdmin(env, fake({ invite: { status: 500, body: { msg: "SMTP down" } } }).f, SUPER, null, body), 502, /SMTP down/);
await rejects("invite sent but grant fails: says so", async () => inviteAdmin(env, fake({ grant: { status: 400, body: { message: "Hanya superadmin boleh mengurus pengguna." } } }).f, SUPER, null, body), 400, /Jemputan dihantar.*Hanya superadmin/);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

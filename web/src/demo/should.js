// Demo-mode support for the PRD v2 "Should" items.
// Mirrors supabase/migrations/20261221001100_prd_v2_should.sql.
import { db } from "./data.js";
import { rpcHandlers, sb } from "./client.js";

// DON-03: slip upload to the private bucket. Only slip/<uuid>.<ext> is accepted, as in the
// storage policy; the file itself is not kept in the preview.
const demoObjects = new Set();
const storageFrom = sb.storage.from;
sb.storage.from = (bucket) => {
  const api = storageFrom(bucket);
  return {
    ...api,
    upload: async (path, file) =>
      bucket === "bukti" && /^slip\/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$/.test(path) && file?.size <= 5 * 1024 * 1024
        ? (demoObjects.add(path), { data: { path }, error: null })
        : api.upload(path, file),
  };
};

const submitNotice = rpcHandlers.submit_donation_notice;
rpcHandlers.submit_donation_notice = (args) => {
  const slip = args.p_slip_path || null;
  if (slip) {
    if (!demoObjects.has(slip)) throw new Error("Slip tidak dijumpai. Sila muat naik semula.");
    if (db.donation_notices.some((n) => n.slip_path === slip)) throw new Error("Slip ini telah digunakan.");
  }
  const out = submitNotice(args);
  const row = db.donation_notices.find((n) => n.notice_no === out.notice_no);
  if (row) row.slip_path = slip;
  return out;
};

// ADM-06: authenticator app. In the preview any 6-digit code is accepted.
let factor = null; // { id, status }
let aal = "aal1";
const QR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff"/><path d="M1 1h7v7H1zM13 1h7v7h-7zM1 13h7v7H1z" fill="none" stroke="#000" stroke-width="1.6"/><text x="10.5" y="12" font-size="3" text-anchor="middle">DEMO</text></svg>',
  );
const ok = (data) => ({ data, error: null });
const err = (message) => ({ data: null, error: { message } });

sb.auth.mfa = {
  getAuthenticatorAssuranceLevel: async () =>
    ok({ currentLevel: aal, nextLevel: factor?.status === "verified" ? "aal2" : "aal1", currentAuthenticationMethods: [] }),
  listFactors: async () => {
    const all = factor ? [{ ...factor, factor_type: "totp" }] : [];
    return ok({ all, totp: all.filter((f) => f.status === "verified") });
  },
  enroll: async () => {
    if (factor?.status === "verified") return err("Pengesahan dua langkah sudah aktif.");
    factor = { id: crypto.randomUUID(), status: "unverified" };
    return ok({ id: factor.id, type: "totp", totp: { qr_code: QR, secret: "DEMODEMODEMODEMO", uri: "" } });
  },
  challengeAndVerify: async ({ factorId, code }) => {
    if (!factor || factor.id !== factorId) return err("Factor not found");
    if (!/^\d{6}$/.test(code)) return err("Invalid TOTP code entered");
    factor.status = "verified";
    aal = "aal2";
    return ok({});
  },
  unenroll: async ({ factorId }) => {
    if (factor?.id === factorId) factor = null;
    aal = "aal1";
    return ok({ id: factorId });
  },
};
sb.auth.refreshSession ??= async () => ok({});
const signIn = sb.auth.signInWithPassword;
sb.auth.signInWithPassword = async (args) => ((aal = "aal1"), signIn(args));

// Invite button (Pengguna & peranan): the real one is the invite-admin Edge Function.
const fnError = (status, error) => ({ data: null, error: { message: "Edge Function returned a non-2xx status code", context: { status, json: async () => ({ error }) } } });
sb.functions = {
  invoke: async (name, { body } = {}) => {
    if (name !== "invite-admin") return fnError(404, "Fungsi tidak wujud.");
    // Tests can simulate "function not deployed yet" (Supabase gateway answers 404 NOT_FOUND).
    if (globalThis.__demoInviteMissing) return { data: null, error: { message: "Edge Function returned a non-2xx status code", context: { status: 404, json: async () => ({ code: "NOT_FOUND", message: "Requested function was not found" }) } } };
    const email = String(body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return fnError(400, "E-mel tidak sah.");
    if (!body?.roles?.length) return fnError(400, "Pilih sekurang-kurangnya satu peranan.");
    const existed = db.admin_users.some((u) => u.email === email);
    rpcHandlers.grant_admin({ p_email: email, p_full_name: String(body.full_name || "").trim(), p_roles: body.roles });
    return { data: { status: existed ? "existing" : "invited", email }, error: null };
  },
};

rpcHandlers.my_mfa_status = () => ({
  has_factor: factor?.status === "verified",
  aal,
  satisfied: aal === "aal2" || factor?.status !== "verified",
});

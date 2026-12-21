// PRD ADM-06: two-step sign-in (TOTP authenticator app) for approvers.
// The database (migration 1100) treats YDP, Bendahari and superadmin as having their role
// only in a session that passed the code step, once they have turned it on.
import { sb } from "./supabase.js";
import { state } from "../state.js";

/** Roles for which the dashboard recommends turning on two-step sign-in. */
export const MFA_ROLES = ["ydp", "bendahari", "superadmin"];

export async function loadMfa() {
  if (!state.session) return (state.mfa = null);
  try {
    const { data, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    state.mfa = error ? null : { current: data.currentLevel, next: data.nextLevel };
  } catch {
    state.mfa = null;
  }
  return state.mfa;
}

/** True when the account has an authenticator but this session has not passed the code step. */
export const mfaPending = () => state.mfa?.next === "aal2" && state.mfa?.current !== "aal2";

/** True when the account has a verified authenticator. */
export const mfaOn = () => state.mfa?.next === "aal2";

export async function verifiedFactor() {
  const { data, error } = await sb.auth.mfa.listFactors();
  if (error) throw error;
  return (data.totp || []).find((f) => f.status === "verified") || null;
}

/** Remove half-finished enrolments so a new one can start. */
export async function dropUnverified() {
  const { data } = await sb.auth.mfa.listFactors();
  for (const f of data?.all || []) {
    if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
  }
}

export async function verifyCode(factorId, code) {
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: String(code).replace(/\s/g, "") });
  if (error) throw new Error(/invalid|expired/i.test(error.message) ? "Kod tidak sah atau telah tamat. Cuba kod terkini dalam aplikasi pengesah." : error.message);
}

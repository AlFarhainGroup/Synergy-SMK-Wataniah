import { esc } from "../../lib/format.js";
import { errorMessage, sb } from "../../lib/supabase.js";
import { formData, toast } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";
import { refreshSession } from "../../session.js";
import { state } from "../../state.js";
import { mfaPending } from "../../lib/mfa.js";

async function viewLogin(a) {
  const linkError = state.authLinkError;
  state.authLinkError = ""; // show once
  if (mfaPending()) {
    location.replace("#dua-langkah");
    return;
  }
  if (state.profile) {
    location.replace("#admin");
    return;
  }
  const n = state.session && !state.profile;
  ((a.innerHTML = `${pageHeading("PENTADBIR", "Log masuk pentadbir", "Untuk AJK PIBG yang dilantik sahaja. Ibu bapa tidak perlu log masuk.")}
  <div class="login-wrap white-card">
  ${linkError ? `<div class="note bad" style="margin:0 0 16px" role="alert"><strong>Pautan tidak sah</strong><p>${esc(linkError)}</p></div>` : ""}
  ${n ? `<div class="note bad" style="margin:0 0 16px"><strong>Akaun belum diberi peranan</strong><p>Anda telah log masuk sebagai ${esc(state.session.user.email)}, tetapi akaun ini belum didaftarkan sebagai pentadbir. Hubungi superadmin SINERGY.</p><a class="secondary btn" href="#log-keluar">Log keluar</a></div>` : ""}
  <form id="login-form"><label for="l-email">E-mel</label><input id="l-email" name="email" type="email" required autocomplete="username">
  <label for="l-pass">Kata laluan</label><input id="l-pass" name="password" type="password" required autocomplete="current-password">
  <button class="primary full" type="submit" style="margin-top:18px">Log masuk</button></form>
  <button class="text-button" id="forgot">Lupa kata laluan?</button></div>`),
    (a.querySelector("#login-form").onsubmit = async (t) => {
      t.preventDefault();
      const e = formData(t.target),
        i = t.target.querySelector("button");
      i.disabled = !0;
      const { error: o } = await sb.auth.signInWithPassword({
        email: e.email,
        password: e.password,
      });
      if (o) {
        (toast(errorMessage(o), "err"), (i.disabled = !1));
        return;
      }
      (await refreshSession(),
        mfaPending()
          ? (location.hash = "dua-langkah")
          : state.profile
            ? (location.hash = "admin")
            : viewLogin(a));
    }),
    (a.querySelector("#forgot").onclick = async () => {
      const email = a.querySelector("#l-email").value.trim();
      if (!email) {
        toast("Masukkan e-mel anda dahulu.", "err");
        return;
      }
      // The reset link returns to this page; init() then opens "Akaun saya".
      const { error: e } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo: location.origin + location.pathname,
      });
      toast(
        e
          ? errorMessage(e)
          : "Jika e-mel ini berdaftar, pautan tetapan semula kata laluan telah dihantar.",
        e ? "err" : "ok",
      );
    }));
}

export { viewLogin };

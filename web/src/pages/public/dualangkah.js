// PRD ADM-06: second sign-in step. Shown after the password when the account has an
// authenticator app; the admin area stays closed until a valid 6-digit code is entered.
import { esc } from "../../lib/format.js";
import { mfaPending, verifiedFactor, verifyCode } from "../../lib/mfa.js";
import { formData, toast } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";
import { refreshSession } from "../../session.js";
import { state } from "../../state.js";

export async function viewDuaLangkah(main) {
  if (!state.session) return location.replace("#log-masuk");
  if (!mfaPending()) return location.replace("#admin");
  const factor = await verifiedFactor();
  if (!factor) return location.replace("#admin");
  main.innerHTML = `${pageHeading("PENTADBIR", "Pengesahan dua langkah", "Masukkan kod 6 digit daripada aplikasi pengesah anda untuk " + esc(state.session.user.email) + ".")}
    <div class="login-wrap white-card"><form id="mfa-form">
      <label for="mfa-code">Kod pengesahan</label>
      <input id="mfa-code" name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" placeholder="123 456" autofocus>
      <button class="primary full" type="submit" style="margin-top:18px">Sahkan</button></form>
      <p class="fine">Telefon hilang atau aplikasi dipadam? Hubungi superadmin SINERGY untuk menetapkan semula pengesahan dua langkah akaun anda.</p>
      <a class="text-button" href="#log-keluar">Log keluar</a></div>`;
  main.querySelector("#mfa-form").onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.submitter;
    btn.disabled = true;
    try {
      await verifyCode(factor.id, formData(e.target).code);
      await refreshSession();
      location.hash = "admin";
    } catch (err) {
      toast(err.message, "err");
      btn.disabled = false;
      e.target.code.select();
    }
  };
}

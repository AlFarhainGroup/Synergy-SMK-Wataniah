// Set a password after following an invite or password-reset e-mail link (PRD ADM-01, ADM-02).
// Needs only the session from the link, not an admin role, so a new AJK member can set a
// password before the superadmin has assigned roles.
import { esc } from "../../lib/format.js";
import { sb } from "../../lib/supabase.js";
import { formData, toast } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";
import { refreshSession } from "../../session.js";
import { state } from "../../state.js";

export async function viewSetPassword(main) {
  if (!state.session) {
    main.innerHTML = `${pageHeading("AKAUN", "Tetapkan kata laluan")}
      <div class="login-wrap white-card"><p>Buka halaman ini melalui pautan dalam e-mel jemputan atau "Lupa kata laluan". Pautan hanya sah sekali dan untuk tempoh terhad.</p>
      <a class="primary btn" href="#log-masuk">Ke halaman log masuk</a></div>`;
    return;
  }
  main.innerHTML = `${pageHeading("AKAUN", "Tetapkan kata laluan", "Untuk " + esc(state.session.user.email) + ". Anda akan log masuk dengan e-mel dan kata laluan ini.")}
    <div class="login-wrap white-card"><form id="setpw-form">
      <label for="sp1">Kata laluan baharu (min. 10 aksara)</label><input id="sp1" name="p1" type="password" required minlength="10" autocomplete="new-password">
      <label for="sp2">Ulang kata laluan</label><input id="sp2" name="p2" type="password" required minlength="10" autocomplete="new-password">
      <p class="fine">Gunakan frasa panjang yang tidak digunakan di tempat lain. Jangan kongsi kata laluan dengan AJK lain.</p>
      <button class="primary full" type="submit" style="margin-top:14px">Simpan kata laluan</button></form></div>`;
  main.querySelector("#setpw-form").onsubmit = async (e) => {
    e.preventDefault();
    const { p1, p2 } = formData(e.target);
    if (p1 !== p2) return toast("Kata laluan tidak sama.", "err");
    const btn = e.submitter;
    btn.disabled = true;
    const { error } = await sb.auth.updateUser({ password: p1 });
    btn.disabled = false;
    if (error) return toast(error.message, "err");
    state.recovery = false;
    await refreshSession();
    toast("Kata laluan disimpan.");
    location.hash = state.profile ? "admin" : "log-masuk"; // log-masuk explains when no role is assigned yet
  };
}

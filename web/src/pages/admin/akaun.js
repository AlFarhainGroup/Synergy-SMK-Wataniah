import { esc } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { formData, tag, toast } from "../../lib/ui.js";
import { adminHeading, run } from "./common.js";
import { hasRole, state } from "../../state.js";
import { sb, unwrap } from "../../lib/supabase.js";

const ALERT_ROLES = ["aduan_penyaring", "ydp", "pengetua"];

// Displays 60123456789 as 012-345 6789 for editing.
const localPhone = (p) => {
  if (!p) return "";
  const d = p.startsWith("60") ? "0" + p.slice(2) : "+" + p;
  return /^01\d{8,9}$/.test(d) ? d.slice(0, 3) + "-" + d.slice(3, d.length - 4) + " " + d.slice(-4) : d;
};

function alertCardHtml(p) {
  return `<article class="white-card" id="wa-card"><h2>Makluman aduan WhatsApp</h2>
  <p class="fine">Terima WhatsApp apabila aduan <b>segera</b> belum disaring, aduan diberi keutamaan <b>merah</b>, atau aduan <b>melepasi tempoh respons</b>${hasRole("pengetua") && !hasRole("aduan_penyaring", "ydp") ? " (Pengetua: makluman lewat tempoh sahaja)" : ""}.
  Mesej hanya mengandungi no. rujukan, kategori dan tarikh akhir, tanpa butiran aduan atau identiti pengadu.</p>
  <p>${p?.enabled ? tag("Makluman aktif", "ok") : tag("Tidak aktif")}</p>
  <form id="wa-form">
    <label for="wa-phone">Nombor WhatsApp anda</label><input id="wa-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="012-345 6789" maxlength="20" value="${esc(localPhone(p?.whatsapp_phone))}">
    <label class="check"><input type="checkbox" id="wa-on" name="enabled" ${p?.enabled ? "checked" : ""}> Saya bersetuju nombor ini disimpan dan digunakan oleh PIBG untuk makluman aduan sahaja. Saya boleh berhenti bila-bila masa.</label>
    <button class="primary" type="submit" style="margin-top:14px">Simpan tetapan makluman</button></form></article>`;
}

async function adminAccount(a) {
  const showAlerts = hasRole(...ALERT_ROLES);
  const prefs = showAlerts ? await unwrap(sb.rpc("my_alert_prefs")).catch(() => null) : null;
  ((a.innerHTML = `${adminHeading("Akaun saya", state.recovery ? "Tetapkan kata laluan baharu anda." : "")}
  <div class="toilet-grid"><article class="white-card"><h2>${esc(state.profile.full_name)}</h2><p>${esc(state.profile.email || state.session.user.email)}</p><p>${state.profile.roles.map((n) => tag(LABELS.roles[n] || n)).join(" ")}</p>
  <a class="secondary btn" href="#log-keluar">Log keluar</a></article>
  <article class="white-card"><h2>Tukar kata laluan</h2><form id="pw-form">
    <label for="pw1">Kata laluan baharu (min. 10 aksara)</label><input id="pw1" name="p1" type="password" required minlength="10" autocomplete="new-password">
    <label for="pw2">Ulang kata laluan</label><input id="pw2" name="p2" type="password" required minlength="10" autocomplete="new-password">
    <button class="primary" type="submit" style="margin-top:14px">Simpan kata laluan</button></form></article>${showAlerts ? alertCardHtml(prefs) : ""}</div>`),
    (a.querySelector("#pw-form").onsubmit = async (n) => {
      n.preventDefault();
      const t = formData(n.target);
      if (t.p1 !== t.p2) {
        toast("Kata laluan tidak sama.", "err");
        return;
      }
      (await run(
        n.submitter,
        async () => {
          const { error: i } = await sb.auth.updateUser({
            password: t.p1,
          });
          if (i) throw i;
        },
        "Kata laluan dikemas kini.",
      )) && ((state.recovery = !1), n.target.reset());
    }));
  const wa = a.querySelector("#wa-form");
  wa &&
    (wa.onsubmit = async (n) => {
      n.preventDefault();
      const enabled = wa.querySelector("#wa-on").checked,
        phone = wa.querySelector("#wa-phone").value.trim();
      if (enabled && !phone) {
        toast("Masukkan nombor WhatsApp.", "err");
        return;
      }
      (await run(
        n.submitter,
        () => unwrap(sb.rpc("set_my_whatsapp", { p_phone: phone, p_enabled: enabled })),
        enabled ? "Makluman WhatsApp diaktifkan." : "Tetapan makluman disimpan.",
      )) && adminAccount(a);
    });
}

export { adminAccount };

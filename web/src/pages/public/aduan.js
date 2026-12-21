import { esc, todayMYT } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { formData, openDialog, optionsHtml, toast } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";
import { privacyHtml } from "./privacy.js";
import { loadComplaintStats, statsSummaryHtml } from "./statistik.js";
import { state } from "../../state.js";

async function viewAduan(a) {
  const n = state.settings.aduan || {};
  a.innerHTML = `${pageHeading("SALURAN SULIT", "Aduan & suara warga sekolah", "Untuk keselamatan fizikal, kebajikan dan emosi murid. Identiti anda dilindungi.")}
  <div class="note bad"><strong>Kecemasan?</strong><p>${esc(n.kecemasan || "Jika murid dalam bahaya sekarang, hubungi 999 atau pihak sekolah dengan segera.")}</p></div>
  <div class="control-grid" style="margin-top:20px"><article class="white-card"><h3><span class="dot red"></span>Merah</h3><p>Risiko kepada keselamatan murid. Dirujuk segera.</p></article>
  <article class="white-card"><h3><span class="dot amber"></span>Kuning</h3><p>Perlu tindakan, tidak kritikal. Disaring dalam 24 jam.</p></article>
  <article class="white-card"><h3><span class="dot green"></span>Hijau</h3><p>Cadangan dan maklum balas umum. Disemak dalam 3–5 hari bekerja.</p></article></div>
  ${
    n.dibuka === !1
      ? '<article class="empty-state" style="margin-top:22px"><h2>Saluran aduan ditutup buat sementara waktu</h2></article>'
      : `
  <div class="toilet-grid"><article class="white-card"><h2>Hantar aduan</h2>
  <form id="c-form">
    <label for="c-cat">Kategori</label><select id="c-cat" name="category" required>${optionsHtml(LABELS.complaint_cat, "")}</select>
    <label for="c-desc">Apa yang berlaku?</label><textarea id="c-desc" name="description" rows="6" required minlength="20" maxlength="5000" placeholder="Nyatakan apa, bila dan di mana. Elakkan menulis nama murid jika tidak perlu."></textarea>
    <label for="c-grp">Anda ialah</label><select id="c-grp" name="reporter_group" required>${optionsHtml(LABELS.reporter_group, "ibu_bapa")}</select>
    <label for="c-loc">Lokasi (pilihan)</label><input id="c-loc" name="location" maxlength="200">
    <label for="c-date">Tarikh kejadian (pilihan)</label><input id="c-date" name="date" type="date" max="${todayMYT()}">
    <label class="check"><input type="checkbox" name="urgent"> Melibatkan keselamatan murid sekarang</label>
    <label class="check"><input type="checkbox" name="anonymous" checked id="c-anon"> Hantar tanpa nama</label>
    <div id="c-contact" hidden>
      <label for="c-name">Nama</label><input id="c-name" name="name" maxlength="120" autocomplete="name">
      <label for="c-phone">No. telefon</label><input id="c-phone" name="phone" maxlength="30" inputmode="tel" autocomplete="tel">
      <label for="c-email">E-mel</label><input id="c-email" name="email" type="email" maxlength="160" autocomplete="email">
      <p class="fine">Hanya pegawai yang diberi kuasa khas boleh melihat maklumat hubungan anda.</p>
    </div>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    ${privacyHtml("aduan")}
    <button class="primary full" type="submit" style="margin-top:18px">Hantar aduan sulit</button>
  </form></article>
  <article class="white-card"><h2>Bagaimana aduan diurus</h2><ul class="impact-list">
    <li>Aduan disaring oleh penyaring yang dilantik PIBG dan diberi keutamaan merah, kuning atau hijau.</li>
    <li>Identiti pengadu disimpan berasingan daripada kandungan aduan.</li>
    <li>Tindakan dijalankan melalui saluran rasmi sekolah dan PPD; tiada pendedahan awam.</li>
    <li>Anda akan menerima no. rujukan dan kod semakan untuk menyemak status.</li></ul>
    <button class="secondary" data-go="semak" style="margin-top:16px">Semak status aduan</button>
    <h3 style="margin-top:22px">Statistik aduan</h3><div id="c-stats"><p class="fine">Memuatkan…</p></div>
    <button class="text-button" data-go="statistik-aduan">Lihat statistik penuh</button></article></div>`
  }`;
  const statsBox = a.querySelector("#c-stats");
  statsBox &&
    loadComplaintStats()
      .then((st) => (statsBox.innerHTML = statsSummaryHtml(st)))
      .catch(() => (statsBox.innerHTML = '<p class="fine">Statistik belum tersedia.</p>'));
  const t = a.querySelector("#c-form");
  t &&
    ((a.querySelector("#c-anon").onchange = (e) =>
      (a.querySelector("#c-contact").hidden = e.target.checked)),
    (t.onsubmit = async (e) => {
      e.preventDefault();
      const i = formData(t),
        o = t.querySelector("button[type=submit]");
      o.disabled = !0;
      try {
        const l = await unwrap(
          sb.rpc("submit_complaint", {
            p_category: i.category,
            p_description: i.description,
            p_location: i.location || null,
            p_incident_date: i.date || null,
            p_urgent: i.urgent,
            p_anonymous: i.anonymous,
            p_name: i.name || null,
            p_phone: i.phone || null,
            p_email: i.email || null,
            p_relationship: i.anonymous ? null : i.reporter_group,
            p_reporter_group: i.reporter_group,
            p_website: i.website || null,
          }),
        );
        (t.reset(),
          (a.querySelector("#c-contact").hidden = !0),
          openDialog(
            "ADUAN DITERIMA",
            `<h2>Terima kasih. Aduan anda telah diterima.</h2>
        <div class="code-box"><span>No. rujukan</span><strong>${esc(l.ref)}</strong></div>
        <div class="code-box"><span>Kod semakan (simpan secara peribadi)</span><strong>${esc(l.token)}</strong></div>
        <p class="muted">Kod ini hanya dipaparkan sekali. Gunakan kedua-duanya di halaman Semak status.</p>
        <button class="primary full" data-go="semak">Faham</button>`,
          ));
      } catch (l) {
        toast(l.message, "err");
      }
      o.disabled = !1;
    }));
}

export { viewAduan };

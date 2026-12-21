import { esc, todayMYT } from "../../lib/format.js";
import { publicUrl, sb, unwrap } from "../../lib/supabase.js";
import { SLIP_ACCEPT, uploadSlip } from "../../lib/files.js";
import { closeDialog, formData, openDialog, toast } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";
import { privacyHtml } from "./privacy.js";
import { state } from "../../state.js";
import { paymentChannel } from "../../lib/payment.js";

async function viewSumbang(a, n, t) {
  const e = await unwrap(
    sb.from("public_project_summary").select("slug,name,is_fund").order("sort"),
  );
  if (!t()) return;
  // Official channel: the PIBG DuitNow QR, or details saved by the Bendahari (src/lib/payment.js).
  const i = paymentChannel(),
    o = i.qr,
    l = n[0] || "";
  ((a.innerHTML = `${pageHeading("SALURAN SUMBANGAN", "Sumbang kepada PIBG", "Bayar terus ke akaun rasmi PIBG, kemudian maklumkan kepada Bendahari untuk dipadankan dengan penyata bank.")}
  <div class="toilet-grid"><article class="white-card"><h2>1. Bayar ke akaun rasmi PIBG</h2>
    ${o ? `<img class="qr" src="${esc(o)}" alt="QR rasmi PIBG SMKA Wataniah">` : ""}
    <dl class="pay-dl"><div><dt>Nama akaun</dt><dd>${esc(i.nama_akaun || "—")}</dd></div><div><dt>Bank</dt><dd>${esc(i.bank || "—")}</dd></div>${i.no_akaun ? `<div><dt>No. akaun</dt><dd>${esc(i.no_akaun)}</dd></div>` : ""}</dl>
    <p class="fine" style="text-align:center">Imbas dengan aplikasi bank atau e-dompet yang menyokong DuitNow QR. Menggunakan telefon ini? Simpan QR, kemudian pilih "imbas dari galeri" dalam aplikasi bank.<br><a class="secondary btn" href="${esc(o)}" download="QR-DuitNow-PIBG-SMKA-Wataniah.png" style="margin-top:8px">Simpan QR</a></p>
    <div class="note" style="margin-top:14px"><strong>Pastikan nama penerima betul.</strong><p>Jangan bayar kepada akaun peribadi. Akaun rasmi hanya seperti yang dipaparkan di sini.</p></div></article>
  <article class="white-card"><h2>2. Maklumkan sumbangan anda</h2><p class="fine top-gap">Nama dan telefon pilihan sahaja; tidak dipaparkan kepada umum.</p>
  <form id="notice-form">
    <label for="n-project">Projek</label><select id="n-project" name="project" required>${e.map((d) => `<option value="${esc(d.slug)}" ${d.slug === l ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>
    <label for="n-amount">Amaun (RM)</label><input id="n-amount" name="amount" type="number" min="1" max="1000000" step="0.01" required inputmode="decimal">
    <label for="n-date">Tarikh bayaran</label><input id="n-date" name="date" type="date" required max="${todayMYT()}" value="${todayMYT()}">
    <label for="n-ref">Rujukan bayaran (No. transaksi / DuitNow)</label><input id="n-ref" name="ref" maxlength="120">
    <label for="n-slip">Slip / resit pindahan (pilihan)</label><input id="n-slip" name="slip" type="file" accept="${SLIP_ACCEPT}">
    <p class="fine">JPG, PNG atau PDF, maksimum 5 MB. Hanya Bendahari dan YDP boleh melihatnya; tidak sekali-kali dipaparkan kepada umum.</p>
    <label for="n-name">Nama (pilihan)</label><input id="n-name" name="name" maxlength="120" autocomplete="name">
    <label for="n-phone">No. telefon (pilihan)</label><input id="n-phone" name="phone" maxlength="30" inputmode="tel" autocomplete="tel">
    <label class="check"><input type="checkbox" name="sponsor"> Ini tajaan syarikat / organisasi</label>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    ${privacyHtml("sumbang")}
    <button class="primary full" type="submit">Hantar makluman</button>
  </form></article></div>`),
    (a.querySelector("#notice-form").onsubmit = async (d) => {
      d.preventDefault();
      const u = formData(d.target),
        c = d.target.querySelector("button[type=submit]");
      c.disabled = !0;
      try {
        const slip = await uploadSlip(d.target.querySelector("#n-slip").files[0]);
        const r = await unwrap(
          sb.rpc("submit_donation_notice", {
            p_project_slug: u.project,
            p_amount: Number(u.amount),
            p_paid_date: u.date,
            p_payment_ref: u.ref || null,
            p_name: u.name || null,
            p_phone: u.phone || null,
            p_is_sponsor: u.sponsor,
            p_website: u.website || null,
            ...(slip ? { p_slip_path: slip } : {}),
          }),
        );
        ((openDialog(
          "TERIMA KASIH",
          `<h2>Makluman diterima</h2><p>No. makluman anda: <b>${esc(r.notice_no)}</b>. Bendahari akan memadankan sumbangan dengan penyata bank. Selepas diluluskan, ia akan dikira dalam rekod ketelusan projek.</p><button class="primary full" data-close>Tutup</button>`,
        ).querySelector("[data-close]").onclick = closeDialog),
          d.target.reset());
      } catch (r) {
        toast(r.message, "err");
      }
      c.disabled = !1;
    }));
}

export { viewSumbang };

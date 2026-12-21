// "Bayar" on a project card: shows the official PIBG account and QR (settings "bayaran",
// managed by the Bendahari), then sends the parent to Sumbang & bayaran with the project
// chosen, where the payment is recorded as a donation notice for matching.
import { esc } from "../../lib/format.js";
import { publicUrl } from "../../lib/supabase.js";
import { openDialog, closeDialog, toast } from "../../lib/ui.js";
import { state } from "../../state.js";

export function openPayDialog(slug, name) {
  const b = state.settings.bayaran || {};
  if (!b.disahkan) {
    openDialog(
      "DERMA",
      `<h2>${esc(name)}</h2><p>${esc(b.nota || "Saluran sumbangan akan dipaparkan selepas disahkan oleh Bendahari.")}</p>
      <p class="fine">Untuk keselamatan, jangan bayar kepada mana-mana akaun sehingga akaun rasmi dipaparkan di sini.</p>`,
    );
    return;
  }
  const qr = b.qr_path ? publicUrl("awam", b.qr_path) : "";
  const body = openDialog(
    "DERMA KEPADA AKAUN RASMI PIBG",
    `<h2>${esc(name)}</h2>
    <p class="muted">Imbas QR atau pindahkan ke akaun rasmi PIBG di bawah. Selepas membayar, maklumkan supaya Bendahari dapat memadankan dengan penyata bank.</p>
    ${qr ? `<img class="qr" src="${esc(qr)}" alt="QR rasmi PIBG SMKA Wataniah">` : ""}
    <dl class="pay-dl">
      <div><dt>Nama akaun</dt><dd>${esc(b.nama_akaun || "—")}</dd></div>
      <div><dt>Bank</dt><dd>${esc(b.bank || "—")}</dd></div>
      <div><dt>No. akaun</dt><dd><span id="pay-acc">${esc(b.no_akaun || "—")}</span>${b.no_akaun ? ' <button class="text-button" type="button" id="pay-copy">Salin</button>' : ""}</dd></div>
    </dl>
    <p class="fine">Dalam rujukan bayaran, tulis nama projek atau nama anak supaya mudah dipadankan.</p>
    <div class="note" style="margin-top:10px"><strong>Pastikan nama penerima betul.</strong><p>Jangan bayar kepada akaun peribadi. Akaun rasmi hanya seperti yang dipaparkan di sini.</p></div>
    <div class="actions" style="margin-top:18px"><button class="primary" type="button" id="pay-done">Saya sudah menderma · maklumkan</button></div>`,
  );
  const copy = body.querySelector("#pay-copy");
  copy &&
    (copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(String(b.no_akaun).replace(/\s/g, ""));
        toast("No. akaun disalin.");
      } catch {
        toast("Tidak dapat menyalin. Sila salin secara manual.", "err");
      }
    });
  body.querySelector("#pay-done").onclick = () => {
    closeDialog();
    location.hash = "sumbang/" + slug;
  };
}

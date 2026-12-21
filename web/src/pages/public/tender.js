// PRD TEN-02 / TEN-03: public tender and quotation notices with published results.
import { esc, fmtDate, fmtDateTime, rm2 } from "../../lib/format.js";
import { publicUrl, sb, unwrap } from "../../lib/supabase.js";
import { statusTag } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";

function tenderCard(t) {
  const doc = t.document_path ? publicUrl("awam", t.document_path) : "";
  const result = t.awarded_vendor
    ? `<div class="detail-stat"><span>Keputusan</span><p><b>${esc(t.awarded_vendor)}</b> · ${rm2(t.awarded_amount)}
        ${t.award_date ? " · " + fmtDate(t.award_date) : ""}<br>
        <small>${t.quotes_received != null ? esc(t.quotes_received) + " sebut harga diterima. " : ""}${esc(t.award_reason || "")}</small></p></div>`
    : "";
  return `<article class="white-card tender-card">
    <div class="ann-meta">${statusTag("tender_status", t.status)}<small>${esc(t.ref_no)}</small></div>
    <h3>${esc(t.title)}</h3>
    ${t.project_name ? `<p class="fine">Projek: ${esc(t.project_name)}</p>` : ""}
    ${t.scope ? `<p>${esc(t.scope)}</p>` : ""}
    <ul class="detail-list">
      <li><span>Tarikh tutup</span><b>${fmtDateTime(t.closing_at)}</b></li>
      ${t.how_to_submit ? `<li><span>Cara menghantar</span><b>${esc(t.how_to_submit)}</b></li>` : ""}
      ${t.contact ? `<li><span>Hubungi</span><b>${esc(t.contact)}</b></li>` : ""}
    </ul>
    ${result}
    ${doc ? `<a class="secondary" href="${esc(doc)}" target="_blank" rel="noopener">Dokumen sebut harga (PDF)</a>` : ""}
  </article>`;
}

export async function viewTender(main, _params, alive) {
  const list = await unwrap(sb.from("public_tenders").select("*").order("closing_at", { ascending: false }));
  if (!alive()) return;
  const open = list.filter((t) => t.status === "dibuka");
  const rest = list.filter((t) => t.status !== "dibuka");
  main.innerHTML = `${pageHeading("PEROLEHAN TELUS", "Sebut harga & tender", "Notis sebut harga projek PIBG dan keputusan yang telah diluluskan YDP. Penghantaran dibuat secara bersampul, bukan dalam talian.")}
    <div class="section-heading"><div><h2>Dibuka</h2></div></div>
    <div class="ann-grid">${open.map(tenderCard).join("") || '<p class="fine">Tiada sebut harga dibuka sekarang.</p>'}</div>
    <div class="section-heading"><div><h2>Ditutup & keputusan</h2></div></div>
    <div class="ann-grid">${rest.map(tenderCard).join("") || '<p class="fine">Belum ada rekod.</p>'}</div>
    <div class="note"><strong>Konflik kepentingan</strong><p>AJK yang terlibat menilai sebut harga membuat akuan konflik kepentingan. Keputusan hanya diterbitkan selepas diluluskan YDP.</p></div>`;
}

import { esc, fmtDate, pct, rm, rm2 } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { signedUrl } from "../../lib/supabase.js";
import { tag } from "../../lib/ui.js";

function pageHeading(a, n, t, e = "") {
  return `<div class="heading"><div><span class="eyebrow">${esc(a)}</span><h1>${esc(n)}</h1>${t ? `<p>${esc(t)}</p>` : ""}</div>${e}</div>`;
}

function projectCard(a) {
  return `<article class="project ${a.is_featured ? "featured" : ""}"><span class="project-number">${esc(a.priority_label || LABELS.pillar[a.pillar] || "Projek")}</span>
  <h3>${esc(a.name)}</h3><p>${esc(a.summary || "")}</p>
  <div class="project-budget"><div><span>${esc(a.budget_label || "Anggaran cadangan")}</span><b>${a.is_fund ? "Dana terbuka" : rm(a.budget)}</b></div>
  ${a.budget_status === "diluluskan" ? tag("Bajet diluluskan", "ok") : tag("Untuk pertimbangan")}</div>
  <div class="project-footer">Kutipan disahkan: <b>${rm(a.kutipan)}</b> · Baki: <b>${rm(a.baki)}</b><br>${esc(a.status_text || "Kemajuan fizikal: belum disahkan")}</div>
  <div class="project-actions"><button class="secondary" data-go="projek/${esc(a.slug)}">Lihat butiran projek</button>
  <button class="pay-btn" type="button" data-pay="${esc(a.slug)}" data-name="${esc(a.name)}" aria-label="Bayar sumbangan untuk ${esc(a.name)}">Bayar</button></div></article>`;
}

async function docListHtml(a) {
  if (!a.length)
    return '<p class="fine">Tiada dokumen diterbitkan lagi. Bukti akan dimuat naik selepas disahkan.</p>';
  const n = await Promise.all(a.map((t) => signedUrl(t.storage_path)));
  return `<ul class="doc-list">${a
    .map(
      (
        t,
        e,
      ) => `<li><span>${esc(LABELS.doc_type[t.doc_type] || t.doc_type)}</span>
    ${n[e] ? `<a href="${esc(n[e])}" target="_blank" rel="noopener">${esc(t.title)}</a>` : esc(t.title)}
    <small>${fmtDate(t.published_at)}</small></li>`,
    )
    .join("")}</ul>`;
}

function txnTableHtml(a, n = !1) {
  return a.length
    ? `<div class="table-scroll"><table><thead><tr><th>Tarikh</th><th>Rujukan</th>${n ? "<th>Projek</th>" : ""}<th>Fasa</th><th>Jenis</th><th>Catatan</th><th class="right">Amaun</th></tr></thead><tbody>
  ${a
    .map(
      (
        t,
      ) => `<tr class="${t.status === "dibatalkan" ? "voided" : ""}"><td>${fmtDate(t.txn_date)}</td><td>${esc(t.ref_no)}</td>
  ${n ? `<td>${esc(t.project_name)}</td>` : ""}<td>${t.phase_no ? "Fasa " + esc(t.phase_no) : "—"}</td>
  <td>${esc(LABELS.txn_type[t.txn_type])}${t.source_category ? " · " + esc(LABELS.source[t.source_category]) : ""}</td>
  <td>${esc(t.public_note || "")}${t.status === "dibatalkan" ? `<br><small class="bad-text">Dibatalkan: ${esc(t.void_reason || "")}</small>` : ""}</td>
  <td class="right ${t.txn_type === "kutipan" ? "in" : "out"}">${t.txn_type === "kutipan" ? "+" : "−"}${rm2(t.amount)}</td></tr>`,
    )
    .join("")}
  </tbody></table></div>`
    : '<p class="fine">Tiada transaksi diluluskan lagi. Rekod hanya dipaparkan selepas disemak dan diluluskan oleh dua pegawai berasingan.</p>';
}

function sourceBarsHtml(a) {
  const n = {};
  for (const e of a)
    n[e.source_category] = (n[e.source_category] || 0) + Number(e.jumlah);
  const t = Math.max(1, ...Object.values(n));
  return Object.keys(LABELS.source)
    .map(
      (e) => `<div class="src-row"><span>${esc(LABELS.source[e])}</span>
    <div class="budget-bar"><i style="width:${pct(n[e] || 0, t)}%"></i></div><b>${rm(n[e] || 0)}</b></div>`,
    )
    .join("");
}

function checklistHtml(a) {
  return a.length
    ? `<p class="fine" style="margin:0 0 12px"><b>${a.filter((t) => t.status === "selesai").length} daripada ${a.length}</b> selesai</p><div class="checklist">${a
        .map(
          (
            t,
            e,
          ) => `<article><span class="step ${t.status === "selesai" ? "done" : ""}">${t.status === "selesai" ? "✓" : String(e + 1).padStart(2, "0")}</span>
    <div><h3>${esc(t.title)}</h3><p>${t.pic_text ? `<b>${esc(t.pic_text)}:</b> ` : ""}${esc(t.description || "")}</p>${t.due_date ? `<p class="fine" style="margin:4px 0 0">Tarikh sasaran: ${fmtDate(t.due_date)}</p>` : ""}</div>
    ${tag(t.status === "selesai" ? "Selesai" : t.status_label || LABELS.task_status[t.status], t.status === "selesai" ? "ok" : "")}</article>`,
        )
        .join("")}</div>`
    : '<p class="fine">Tiada senarai lagi.</p>';
}

export {
  pageHeading,
  projectCard,
  docListHtml,
  txnTableHtml,
  sourceBarsHtml,
  checklistHtml,
};

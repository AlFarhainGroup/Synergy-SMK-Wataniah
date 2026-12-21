import { esc, fmtDate, pct, rm, sumBy } from "../../lib/format.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { pageHeading, projectCard, sourceBarsHtml } from "./shared.js";
import { state } from "../../state.js";
import { announcementsPreviewHtml, loadAnnouncements, upcomingEventsHtml } from "./pengumuman.js";
import { bindTrend, sourceTableHtml, trendSectionHtml } from "./trend.js";

async function viewRingkasan(a, n, t) {
  const [e, i, ann, mon] = await Promise.all([
    unwrap(sb.from("public_project_summary").select("*").order("sort")),
    unwrap(sb.from("public_source_summary").select("*")),
    loadAnnouncements().catch(() => []),
    unwrap(sb.from("public_monthly_summary").select("*")).catch(() => []),
  ]);
  if (!t()) return;
  const o = e.filter((y) => !y.is_fund),
    l = sumBy(o, "budget"),
    d = o.every((y) => y.budget_status === "diluluskan"),
    u = sumBy(e, "kutipan"),
    c = sumBy(e, "perbelanjaan"),
    r = sumBy(e, "komitmen"),
    k = sumBy(e, "baki"),
    b = e.find((y) => y.is_featured) || o[0],
    m = state.settings.mat || {};
  a.innerHTML = `
  ${pageHeading("SMKAW 2030", "Ringkasan dana pembangunan", "Keselamatan, kebajikan dan kecemerlangan pelajar.", b ? `<button class="primary" data-go="projek/${esc(b.slug)}">Buka projek perintis</button>` : "")}
  <div class="overview"><article class="fund-card">
    <div class="card-top"><span>${d ? "Bajet portfolio diluluskan" : "Anggaran portfolio"}</span><span class="tag dark-tag">${d ? "Diluluskan AJK" : "Sebahagian masih anggaran"}</span></div>
    <div class="fund-main"><div><span>Jumlah ${o.length} projek pembangunan</span><strong>${rm(l)}</strong></div>
      <div class="target"><span>Kutipan disahkan</span><b>${rm(u)}</b></div></div>
    <progress max="100" value="${pct(u, l).toFixed(1)}"></progress>
    <div class="progress-label"><span><b>${pct(u, l).toFixed(1)}%</b> daripada anggaran terkumpul</span><span>Kutipan tidak mewakili kemajuan fizikal</span></div>
    <div class="fund-footer"><div><b>${rm(c)}</b><span>Perbelanjaan diluluskan</span></div><div><b>${rm(r)}</b><span>Komitmen belum dibayar</span></div><div><b>${rm(k)}</b><span>Baki tersedia</span></div></div>
  </article>
  ${
    b
      ? `<article class="status-card"><span class="eyebrow">KEUTAMAAN PERTAMA</span><h2>${esc(b.name)}</h2><p>${esc(b.summary || "")}</p>
    <div class="status-line"><span>Anggaran</span><b>${rm(b.budget)}</b></div>
    <div class="status-line"><span>Status</span><b>${esc(b.status_text || "—")}</b></div>
    <button class="primary full" data-go="projek/${esc(b.slug)}">Lihat projek</button></article>`
      : ""
  }</div>
  <div class="note"><strong>Persediaan ${esc(m.tajuk || "Mesyuarat Agung Tahunan")}</strong><p>${esc(m.tarikh ? "Tarikh: " + fmtDate(m.tarikh) + (m.lokasi ? " · " + m.lokasi : "") : "Sasaran: " + (m.sasaran || "belum ditetapkan"))}. Semak tarikh, dokumen, pelantikan dan urusan perasmi.</p><button class="secondary" data-go="mat">Buka persediaan MAT</button></div>
  ${announcementsPreviewHtml(ann)}
  ${upcomingEventsHtml(ann)}
  <div class="section-heading"><div><h2>Project Bank</h2><p>Bajet setiap projek, kutipan dan baki yang telah diluluskan.</p></div><button class="text-button" data-go="projek">Lihat semua projek</button></div>
  <div class="projects-grid four-projects">${o.map(projectCard).join("")}</div>
  <div class="section-heading"><div><h2>Sumber dana</h2><p>Sumbangan, tajaan, jualan dan yuran direkod berasingan.</p></div><button class="text-button" data-go="ketelusan">Lihat rekod penuh</button></div>
  <div class="white-card">${sourceBarsHtml(i)}${sourceTableHtml(i, e)}</div>
  ${trendSectionHtml(e)}
  ${d ? "" : '<div class="note"><strong>Semakan bajet diperlukan</strong><p>Sebahagian bajet masih anggaran dan belum diluluskan AJK. Angka akan dikemas kini selepas keputusan mesyuarat.</p></div>'}
  <div class="note"><strong>Ibu bapa memantau, pentadbir mengurus.</strong><p>Jumlah kutipan, penggunaan dana, baki dan bukti hanya diterbitkan selepas disahkan. Tiada akses terus kepada akaun bank.</p></div>`;
  bindTrend(a, mon);
}

export { viewRingkasan };

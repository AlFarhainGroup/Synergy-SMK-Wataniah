// PRD DSH-04 / DSH-05: fund analytics. Monthly collections vs. spending for the
// last 12 months (filterable by project), with a table alternative (NFR-06).
import { esc, rm } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";

const MONTHS = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];

// The 12 month keys (YYYY-MM) ending with the current month in Malaysia time.
function last12() {
  const [y, m] = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).split("-").map(Number);
  const out = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

const monthLabel = (k) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`;

function series(rows, slug) {
  const by = Object.fromEntries(last12().map((k) => [k, { k, in: 0, out: 0 }]));
  for (const r of rows) {
    const k = String(r.bulan).slice(0, 7);
    if (!by[k] || (slug && r.project_slug !== slug)) continue;
    by[k].in += Number(r.kutipan) || 0;
    by[k].out += Number(r.perbelanjaan) || 0;
  }
  return Object.values(by);
}

function chartHtml(data) {
  const max = Math.max(1, ...data.flatMap((d) => [d.in, d.out]));
  const h = (v) => (v > 0 ? Math.max(2, (v / max) * 100) : 0);
  const totalIn = data.reduce((s, d) => s + d.in, 0), totalOut = data.reduce((s, d) => s + d.out, 0);
  return `<div class="trend-legend"><span><i class="sw in"></i>Kutipan <b>${rm(totalIn)}</b></span><span><i class="sw out"></i>Perbelanjaan <b>${rm(totalOut)}</b></span></div>
  <div class="trend" role="img" aria-label="Kutipan dan perbelanjaan bulanan, 12 bulan terakhir. Butiran dalam jadual di bawah.">
    <div class="trend-axis" aria-hidden="true"><span>${rm(max)}</span><span>${rm(max / 2)}</span><span>RM0</span></div>
    <div class="trend-plot">${data
      .map(
        (d) => `<div class="trend-month" tabindex="0" aria-label="${monthLabel(d.k)}: kutipan ${rm(d.in)}, perbelanjaan ${rm(d.out)}">
        <div class="trend-bars"><i class="in" style="height:${h(d.in)}%"></i><i class="out" style="height:${h(d.out)}%"></i></div>
        <small>${monthLabel(d.k)}</small>
        <div class="trend-tip" role="tooltip"><b>${monthLabel(d.k)}</b><span><i class="sw in"></i>Kutipan ${rm(d.in)}</span><span><i class="sw out"></i>Perbelanjaan ${rm(d.out)}</span></div>
      </div>`,
      )
      .join("")}</div>
  </div>
  <details class="table-view"><summary>Lihat sebagai jadual</summary><div class="table-scroll"><table>
    <thead><tr><th>Bulan</th><th class="num">Kutipan</th><th class="num">Perbelanjaan</th></tr></thead>
    <tbody>${data.map((d) => `<tr><td>${monthLabel(d.k)}</td><td class="num">${rm(d.in)}</td><td class="num">${rm(d.out)}</td></tr>`).join("")}</tbody>
    <tfoot><tr><th>Jumlah</th><th class="num">${rm(totalIn)}</th><th class="num">${rm(totalOut)}</th></tr></tfoot>
  </table></div></details>`;
}

/** Section with a project filter; wire it up with bindTrend() after rendering. */
export function trendSectionHtml(projects) {
  return `<div class="section-heading"><div><h2>Trend 12 bulan</h2><p>Kutipan dan perbelanjaan yang diluluskan setiap bulan.</p></div>
    <label class="trend-filter"><span class="sr-only">Tapis projek</span><select id="trend-project"><option value="">Semua projek</option>${projects
      .map((p) => `<option value="${esc(p.slug)}">${esc(p.name)}</option>`)
      .join("")}</select></label></div>
  <div class="white-card" id="trend-box"></div>`;
}

export function bindTrend(root, rows) {
  const box = root.querySelector("#trend-box"), sel = root.querySelector("#trend-project");
  if (!box) return;
  const draw = () => (box.innerHTML = chartHtml(series(rows, sel.value)));
  sel.onchange = draw;
  draw();
}

/** Table alternative for the sources chart (DSH-04). */
export function sourceTableHtml(rows, projects) {
  const name = Object.fromEntries(projects.map((p) => [p.id, p.name]));
  const total = rows.reduce((s, r) => s + Number(r.jumlah), 0);
  return `<details class="table-view"><summary>Lihat sebagai jadual</summary><div class="table-scroll"><table>
    <thead><tr><th>Projek</th><th>Sumber</th><th class="num">Bil.</th><th class="num">Jumlah</th></tr></thead>
    <tbody>${rows
      .map((r) => `<tr><td>${esc(name[r.project_id] || "—")}</td><td>${esc(LABELS.source[r.source_category] || r.source_category || "—")}</td><td class="num">${r.bil}</td><td class="num">${rm(r.jumlah)}</td></tr>`)
      .join("") || '<tr><td colspan="4">Tiada kutipan diluluskan lagi.</td></tr>'}</tbody>
    <tfoot><tr><th colspan="3">Jumlah</th><th class="num">${rm(total)}</th></tr></tfoot></table></div></details>`;
}

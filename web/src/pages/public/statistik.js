// PRD ADU-06: public aduan statistics. Counts only; never case details. Categories
// with fewer than 3 cases in a month are already removed by the database view.
import { esc, pct } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { pageHeading } from "./shared.js";

const MONTHS = 6;
const monthLabel = (d) => new Date(d + "T00:00:00+08:00").toLocaleDateString("ms-MY", { month: "short", year: "numeric" });

export async function loadComplaintStats() {
  const since = new Date();
  since.setMonth(since.getMonth() - (MONTHS - 1));
  const from = since.toISOString().slice(0, 7) + "-01";
  const [rows, cats] = await Promise.all([
    unwrap(sb.from("public_complaint_stats").select("*").gte("bulan", from)),
    unwrap(sb.from("public_complaint_categories").select("*").gte("bulan", from)),
  ]);
  const total = rows.reduce((s, r) => s + r.bil, 0);
  const by = (key) => rows.reduce((m, r) => ((m[r[key]] = (m[r[key]] || 0) + r.bil), m), {});
  const closed = rows.filter((r) => ["selesai", "ditutup"].includes(r.status));
  const closedCount = closed.reduce((s, r) => s + r.bil, 0);
  const onTime = closed.reduce((s, r) => s + r.bil_dalam_tempoh, 0);
  const catTotals = cats.reduce((m, r) => ((m[r.category] = (m[r.category] || 0) + r.bil), m), {});
  const months = [...new Set(rows.map((r) => r.bulan))].sort();
  return { total, byPriority: by("priority"), byStatus: by("status"), closedCount, onTime, catTotals, months, rows };
}

function bars(map, labels, cls = "") {
  const max = Math.max(1, ...Object.values(map));
  return Object.keys(labels).filter((k) => map[k])
    .map((k) => `<div class="src-row"><span>${esc(labels[k])}</span><div class="budget-bar ${cls}"><i class="${k}" style="width:${pct(map[k], max)}%"></i></div><b>${map[k]}</b></div>`)
    .join("") || '<p class="fine">Tiada data.</p>';
}

/** Short block for the aduan page. */
export function statsSummaryHtml(s) {
  return `<div class="stat-tiles">
    <div><b>${s.total}</b><span>aduan (${MONTHS} bulan)</span></div>
    <div><b class="red-text">${s.byPriority.merah || 0}</b><span>merah</span></div>
    <div><b>${s.closedCount}</b><span>selesai / ditutup</span></div>
    <div><b>${s.closedCount ? Math.round((s.onTime / s.closedCount) * 100) + "%" : "—"}</b><span>dalam tempoh</span></div>
  </div>`;
}

export async function viewStatistik(main, _params, alive) {
  const s = await loadComplaintStats();
  if (!alive()) return;
  const priorities = { merah: "Merah · segera", kuning: "Kuning · 24 jam", hijau: "Hijau · 3–5 hari", belum_disaring: "Belum disaring" };
  const perMonth = s.months.map((m) => [m, s.rows.filter((r) => r.bulan === m).reduce((t, r) => t + r.bil, 0)]);
  main.innerHTML = `${pageHeading("KETELUSAN ADUAN", "Statistik aduan", `Ringkasan ${MONTHS} bulan terkini. Hanya bilangan dipaparkan; tiada butiran kes, lokasi atau identiti.`)}
    ${statsSummaryHtml(s)}
    <div class="toilet-grid">
      <article class="white-card"><h2>Mengikut keutamaan</h2>${bars(s.byPriority, priorities, "prio")}</article>
      <article class="white-card"><h2>Mengikut status</h2>${bars(s.byStatus, LABELS.complaint_status)}</article>
    </div>
    <div class="toilet-grid">
      <article class="white-card"><h2>Mengikut bulan</h2>
        <div class="table-scroll"><table><thead><tr><th>Bulan</th><th class="right">Aduan</th></tr></thead><tbody>
        ${perMonth.map(([m, n]) => `<tr><td>${monthLabel(m)}</td><td class="right">${n}</td></tr>`).join("") || '<tr><td colspan="2">Tiada aduan.</td></tr>'}
        </tbody></table></div></article>
      <article class="white-card"><h2>Mengikut kategori</h2>${bars(s.catTotals, LABELS.complaint_cat)}
        <p class="fine">Kategori dengan kurang daripada 3 kes sebulan tidak dipaparkan untuk melindungi identiti.</p></article>
    </div>
    <div class="actions"><button class="primary" data-go="aduan">Hantar aduan sulit</button><button class="secondary" data-go="semak">Semak status aduan</button></div>`;
}

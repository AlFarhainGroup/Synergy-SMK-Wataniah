// PRD FIN-06: MAT financial report. Per-project collections, spending, commitments and
// balance for a chosen period, as CSV and as a printable A4 page (save as PDF).
// Uses the same rules as the dashboard (approved records only, BR-02 balance).
import { esc, fmtDateTime, rm2, todayMYT } from "../../lib/format.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { downloadCsv } from "../../lib/files.js";
import { closeDialog, formData, openDialog, toast } from "../../lib/ui.js";
import { run } from "./common.js";
import { state } from "../../state.js";

function sums(list) {
  const s = (f) => list.filter(f).reduce((t, x) => t + Number(x.amount), 0);
  const kutipan = s((x) => x.txn_type === "kutipan");
  const komitmen = s((x) => x.txn_type === "komitmen") - s((x) => x.txn_type === "bayar_komitmen");
  const perbelanjaan = s((x) => ["perbelanjaan", "bayar_komitmen"].includes(x.txn_type));
  return { kutipan, komitmen, perbelanjaan, baki: kutipan - perbelanjaan - komitmen };
}

export async function buildMatReport(from, to) {
  const [projects, txns] = await Promise.all([
    unwrap(sb.from("projects").select("id,name,budget,sort").order("sort")),
    unwrap(sb.from("transactions").select("project_id,txn_type,amount,txn_date").eq("status", "diluluskan").lte("txn_date", to)),
  ]);
  const rows = projects.map((p) => {
    const mine = txns.filter((t) => t.project_id === p.id);
    const period = sums(mine.filter((t) => t.txn_date >= from));
    return { name: p.name, budget: Number(p.budget) || 0, ...period, baki_terkumpul: sums(mine).baki };
  }).filter((r) => r.kutipan || r.perbelanjaan || r.komitmen || r.baki_terkumpul || r.budget);
  const total = rows.reduce((t, r) => {
    for (const k of ["budget", "kutipan", "perbelanjaan", "komitmen", "baki", "baki_terkumpul"]) t[k] = (t[k] || 0) + r[k];
    return t;
  }, { name: "JUMLAH" });
  return { rows, total, from, to, by: state.profile?.full_name || "", at: new Date().toISOString() };
}

const HEAD = ["Projek", "Bajet", "Kutipan (tempoh)", "Perbelanjaan (tempoh)", "Komitmen belum dibayar (tempoh)", "Baki (tempoh)", "Baki terkumpul hingga tarikh akhir"];
const cells = (r) => [r.name, r.budget, r.kutipan, r.perbelanjaan, r.komitmen, r.baki, r.baki_terkumpul];

function printHtml(rep) {
  const n = (v) => (typeof v === "number" ? rm2(v) : esc(v));
  return `<!DOCTYPE html><html lang="ms"><head><meta charset="utf-8"><title>Laporan Kewangan MAT ${rep.from} hingga ${rep.to}</title>
<style>@page{size:A4 landscape;margin:14mm}body{font:12px/1.4 system-ui,Segoe UI,Arial,sans-serif;color:#142d25}
h1{font-size:18px;margin:0}p{margin:4px 0 12px;color:#5b6f65}table{width:100%;border-collapse:collapse}
th,td{border:1px solid #cfd9d4;padding:6px 8px;text-align:right}th:first-child,td:first-child{text-align:left}
thead th{background:#eef3f0}tfoot th{background:#eef3f0}footer{margin-top:14px;font-size:11px;color:#5b6f65}</style></head><body>
<h1>PIBG SMKA Wataniah · Laporan Kewangan Mesyuarat Agung Tahunan</h1>
<p>Tempoh ${esc(rep.from)} hingga ${esc(rep.to)} · Rekod yang diluluskan sahaja · Baki = kutipan − perbelanjaan − komitmen belum dibayar</p>
<table><thead><tr>${HEAD.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
<tbody>${rep.rows.map((r) => `<tr>${cells(r).map((c) => `<td>${n(c)}</td>`).join("")}</tr>`).join("")}</tbody>
<tfoot><tr>${cells(rep.total).map((c) => `<th>${n(c)}</th>`).join("")}</tr></tfoot></table>
<footer>Dijana oleh ${esc(rep.by)} pada ${esc(fmtDateTime(rep.at))} (waktu Malaysia) melalui SINERGY PIBG.</footer>
<script>onload=()=>print()</script></body></html>`;
}

export function openMatReport() {
  const today = todayMYT();
  const dlg = openDialog(
    "LAPORAN KEWANGAN MAT",
    `<h2>Laporan kewangan untuk MAT</h2><p class="muted">Kutipan, perbelanjaan, komitmen dan baki setiap projek bagi tempoh dipilih. Angka sama dengan papan pemuka untuk tempoh yang sama.</p>
    <form id="mat-form"><label for="mat-from">Dari</label><input id="mat-from" name="from" type="date" required value="${today.slice(0, 4)}-01-01" max="${today}">
    <label for="mat-to">Hingga</label><input id="mat-to" name="to" type="date" required value="${today}" max="${today}">
    <div class="actions" style="margin-top:14px"><button class="primary" type="submit" name="fmt" value="csv">Muat turun CSV (Excel)</button>
    <button class="secondary" type="submit" name="fmt" value="print">Cetak / simpan PDF</button></div></form>`,
  );
  dlg.querySelector("#mat-form").onsubmit = async (e) => {
    e.preventDefault();
    const { from, to } = formData(e.target);
    if (from > to) return toast("Tarikh mula mesti sebelum tarikh akhir.", "err");
    const fmt = e.submitter?.value || "csv";
    const win = fmt === "print" ? window.open("", "_blank") : null; // open now, before await, to avoid popup blockers
    await run(e.submitter, async () => {
      const rep = await buildMatReport(from, to);
      if (fmt === "csv") {
        downloadCsv(`laporan-kewangan-mat-${from}-hingga-${to}.csv`, HEAD,
          [...rep.rows.map(cells), cells(rep.total), [], [`Dijana oleh ${rep.by} pada ${fmtDateTime(rep.at)}`]]);
      } else if (win) {
        win.document.write(printHtml(rep));
        win.document.close();
      } else {
        throw new Error("Pelayar menyekat tetingkap baharu. Benarkan pop-up dan cuba lagi.");
      }
      closeDialog();
      return true;
    }, fmt === "csv" ? "Laporan dimuat turun." : "");
  };
}

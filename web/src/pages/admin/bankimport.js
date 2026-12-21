// PRD DON-05: import a bank statement (CSV) and get SUGGESTED matches for new donation
// notices. The file is read in the browser only and is never uploaded. Each suggestion must
// be confirmed one by one; confirming does the same as the "Padankan" button (a collection
// transaction is created and still needs approval by another officer).
import { esc, fmtDate, rm2 } from "../../lib/format.js";
import { guessColumns, parseCsv, readCredits, suggestMatches } from "../../lib/bankmatch.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { openDialog, toast } from "../../lib/ui.js";
import { run } from "./common.js";

const colSelect = (id, label, header, value) =>
  `<label for="${id}">${label}</label><select id="${id}">${header
    .map((h, i) => `<option value="${i}" ${i === value ? "selected" : ""}>${esc(h || "Lajur " + (i + 1))}</option>`)
    .join("")}</select>`;

export function openBankImport(projectNames, onDone) {
  const dlg = openDialog(
    "IMPORT PENYATA BANK",
    `<h2>Cadangan padanan daripada penyata bank</h2>
    <p class="muted">Muat turun penyata akaun PIBG dalam format CSV daripada perbankan internet. Fail dibaca dalam pelayar ini sahaja dan tidak dimuat naik.
    Sistem hanya <b>mencadangkan</b> padanan (amaun sama, tarikh dalam ±3 hari, rujukan sepadan diutamakan). Anda perlu mengesahkan setiap padanan (klik "Padankan", kemudian "Sahkan padanan").</p>
    <label for="bi-file">Fail penyata (.csv)</label><input id="bi-file" type="file" accept=".csv,text/csv">
    <div id="bi-cols"></div><div id="bi-result"></div>`,
  );
  let rows = [];
  let matched = false;
  const cols = dlg.querySelector("#bi-cols"),
    result = dlg.querySelector("#bi-result");

  dlg.querySelector("#bi-file").onchange = async (e) => {
    const f = e.target.files[0];
    result.innerHTML = "";
    cols.innerHTML = "";
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return toast("Fail melebihi 2 MB.", "err");
    rows = parseCsv(await f.text());
    // Some banks put account details above the table: start at the first row naming a date column.
    const start = Math.max(0, rows.findIndex((r) => r.some((c) => /tarikh|date/i.test(c))));
    rows = rows.slice(start);
    if (rows.length < 2) return toast("Fail tidak mengandungi baris transaksi.", "err");
    const header = rows[0];
    const g = guessColumns(header);
    cols.innerHTML = `<div class="form-grid">
      ${colSelect("bi-date", "Lajur tarikh", header, Math.max(g.date, 0))}
      ${colSelect("bi-amt", "Lajur amaun masuk (kredit)", header, Math.max(g.amount, 0))}
      ${colSelect("bi-desc", "Lajur keterangan / rujukan", header, Math.max(g.desc, 0))}</div>
      <button class="primary" id="bi-go" type="button" style="margin-top:14px">Cari cadangan padanan</button>`;
    cols.querySelector("#bi-go").onclick = (ev) => suggest(ev.target);
  };

  async function suggest(btn) {
    const c = {
      date: +cols.querySelector("#bi-date").value,
      amount: +cols.querySelector("#bi-amt").value,
      desc: +cols.querySelector("#bi-desc").value,
    };
    const credits = readCredits(rows, c);
    let notices;
    btn.disabled = true;
    try {
      notices = await unwrap(
        sb.from("donation_notices").select("id,notice_no,project_id,amount,paid_date,payment_ref,donor_name").eq("status", "baru").limit(500),
      );
    } catch (err) {
      toast(err.message, "err");
      return;
    } finally {
      btn.disabled = false;
    }
    const pairs = suggestMatches(notices, credits);
    result.innerHTML = `<p class="fine">${credits.length} kemasukan kredit dibaca · ${notices.length} notis baru · <b>${pairs.length} cadangan</b>${notices.length - pairs.length > 0 ? ` · ${notices.length - pairs.length} notis tanpa padanan (semak secara manual)` : ""}</p>
      ${pairs.length ? `<div class="table-scroll"><table><thead><tr><th>Notis</th><th class="right">Amaun</th><th>Tarikh notis</th><th>Tarikh bank</th><th>Keterangan bank</th><th>Sebab</th><th></th></tr></thead><tbody>
      ${pairs.map((p, i) => `<tr><td>${esc(p.notice.notice_no)}<br><small>${esc(projectNames[p.notice.project_id] || "")}${p.notice.payment_ref ? " · " + esc(p.notice.payment_ref) : ""}</small></td>
        <td class="right">${rm2(p.notice.amount)}</td><td>${fmtDate(p.notice.paid_date)}</td><td>${fmtDate(p.credit.date)}</td>
        <td><small>${esc(p.credit.desc || "—")}</small></td><td>${esc(p.reason)}</td>
        <td><button class="mini ok" data-i="${i}" type="button">Padankan</button></td></tr>`).join("")}
      </tbody></table></div>` : ""}`;
    const tbody = result.querySelector("tbody");
    tbody && (tbody.onclick = async (e) => {
      const b = e.target.closest("button[data-i]");
      if (!b) return;
      const p = pairs[+b.dataset.i];
      const ref = (p.credit.desc || `Penyata ${p.credit.date} baris ${p.credit.line}`).slice(0, 120);
      // Two clicks: the first asks, the second confirms (the shared dialog cannot stack a confirm box).
      if (!b.dataset.armed) {
        b.dataset.armed = "1";
        b.textContent = "Sahkan padanan";
        b.title = `Cipta transaksi kutipan ${rm2(p.notice.amount)} dengan rujukan bank "${ref}"`;
        return;
      }
      const ok = await run(b, () => unwrap(sb.rpc("match_donation_notice", { p_id: p.notice.id, p_phase: null, p_bank_ref: ref })), "Dipadankan. Transaksi menunggu kelulusan.");
      if (ok) {
        matched = true;
        b.replaceWith(Object.assign(document.createElement("span"), { className: "tag ok", textContent: "Dipadankan" }));
      }
    });
  }

  // Refresh the list behind the dialog once it closes, if anything was matched.
  document.getElementById("dlg").addEventListener("close", () => matched && onDone && onDone(), { once: true });
}

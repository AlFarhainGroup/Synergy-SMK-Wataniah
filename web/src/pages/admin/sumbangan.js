import { esc, fmtDate, rm2 } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, signedUrl, unwrap } from "../../lib/supabase.js";
import { openBankImport } from "./bankimport.js";
import {
  askConfirm,
  closeDialog,
  formData,
  openDialog,
  statusTag,
  tag,
  toast,
} from "../../lib/ui.js";
import {
  adminHeading,
  loadPhases,
  loadProjects,
  myUserId,
  refresh,
  run,
  tabsHtml,
} from "./common.js";

async function adminDonations(a, n, t) {
  const e = n[0] || "baru";
  let i = sb
    .from("donation_notices")
    .select("*")
    .order("created_at", {
      ascending: !1,
    })
    .limit(300);
  e !== "semua" && (i = i.eq("status", e));
  const [o, l, d] = await Promise.all([
    unwrap(i),
    loadProjects(),
    loadPhases(),
  ]);
  if (!t()) return;
  const u = Object.fromEntries(l.map((r) => [r.id, r.name]));
  a.innerHTML = `${adminHeading("Notis sumbangan", "Makluman daripada penderma. Padankan dengan penyata bank sebelum menjadi transaksi kutipan (yang masih perlu diluluskan pegawai lain).")}
  ${tabsHtml(
    [
      ["baru", "Baru"],
      ["dipadankan", "Dipadankan"],
      ["tidak_dijumpai", "Tidak dijumpai"],
      ["pendua", "Pendua"],
      ["semua", "Semua"],
    ],
    e,
    "admin/sumbangan",
  )}
  <div class="actions" style="margin-bottom:14px"><button class="secondary" id="bank-import" type="button">Import penyata bank (CSV)</button></div>
  <div class="table-scroll white-card"><table><thead><tr><th>No.</th><th>Tarikh bayar</th><th>Projek</th><th class="right">Amaun</th><th>Rujukan</th><th>Penderma</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>
  ${
    o.length
      ? o
          .map(
            (
              r,
            ) => `<tr><td>${esc(r.notice_no)}</td><td>${fmtDate(r.paid_date)}</td><td>${esc(u[r.project_id] || "")}</td><td class="right">${rm2(r.amount)}</td>
    <td>${esc(r.payment_ref || "—")}${r.slip_path ? `<br><button class="text-button" data-act="slip" data-id="${r.id}" type="button">Lihat slip</button>` : ""}</td><td>${esc(r.donor_name || "Tanpa nama")}${r.donor_phone ? "<br><small>" + esc(r.donor_phone) + "</small>" : ""}${r.source_category === "tajaan" ? "<br>" + tag("Tajaan") : ""}</td>
    <td>${statusTag("notice_status", r.status)}</td><td class="acts">${r.status === "baru" ? `<button class="mini ok" data-act="match" data-id="${r.id}">Padankan</button><button class="mini" data-act="nf" data-id="${r.id}">Tidak dijumpai</button><button class="mini" data-act="dup" data-id="${r.id}">Pendua</button>` : ""}</td></tr>`,
          )
          .join("")
      : '<tr><td colspan="8">Tiada notis.</td></tr>'
  }
  </tbody></table></div>`;
  const c = Object.fromEntries(o.map((r) => [r.id, r]));
  a.querySelector("#bank-import").onclick = () => openBankImport(u, refresh);
  a.querySelector("tbody").onclick = async (r) => {
    const k = r.target.closest("[data-act]");
    if (!k) return;
    const b = c[k.dataset.id];
    if (k.dataset.act === "slip") {
      // PRD DON-03: private slip, short-lived link (5 minutes).
      const url = await signedUrl(b.slip_path, 300);
      url ? window.open(url, "_blank", "noopener") : toast("Slip tidak dapat dibuka.", "err");
      return;
    }
    if (k.dataset.act === "match") {
      const m = d.filter((_) => _.project_id === b.project_id),
        y = openDialog(
          "PADANKAN DENGAN PENYATA BANK",
          `<h2>${esc(b.notice_no)} · ${rm2(b.amount)}</h2><p class="muted">Sahkan wang ini telah masuk ke akaun PIBG dalam penyata bank. Satu transaksi kutipan akan dicipta dan perlu diluluskan oleh pegawai lain.</p>
      <form id="m-form"><label for="m-phase">Fasa</label><select id="m-phase" name="phase"><option value="">Peringkat projek</option>${m.map((_) => `<option value="${_.id}">Fasa ${_.phase_no}</option>`).join("")}</select>
      <label for="m-ref">Rujukan dalam penyata bank</label><input id="m-ref" name="ref" required maxlength="120" value="${esc(b.payment_ref || "")}">
      <button class="primary full" type="submit" style="margin-top:16px">Padankan & cipta transaksi</button></form>`,
        );
      y.querySelector("#m-form").onsubmit = async (_) => {
        _.preventDefault();
        const w = formData(_.target);
        (await run(
          _.submitter,
          () =>
            unwrap(
              sb.rpc("match_donation_notice", {
                p_id: b.id,
                p_phase: w.phase || null,
                p_bank_ref: w.ref,
              }),
            ),
          "Dipadankan. Transaksi menunggu kelulusan.",
        )) && (closeDialog(), refresh());
      };
    } else {
      const m = k.dataset.act === "nf" ? "tidak_dijumpai" : "pendua";
      (await askConfirm(
        "Tandakan notis?",
        `${b.notice_no} akan ditanda sebagai "${LABELS.notice_status[m]}".`,
      )) &&
        (await run(
          k,
          () =>
            unwrap(
              sb
                .from("donation_notices")
                .update({
                  status: m,
                  reviewed_by: myUserId(),
                  reviewed_at: new Date().toISOString(),
                })
                .eq("id", b.id),
            ),
          "Dikemas kini.",
        )) &&
        refresh();
    }
  };
}

export { adminDonations };

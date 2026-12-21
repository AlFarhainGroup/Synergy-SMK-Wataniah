import { esc, fmtDate, fmtDateTime } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import {
  closeDialog,
  formData,
  openDialog,
  optionsHtml,
  statusTag,
  tag,
  toast,
} from "../../lib/ui.js";
import { adminHeading, adminNames, refresh, run, tabsHtml } from "./common.js";
import { downloadCsv } from "../../lib/files.js";
import { todayMYT } from "../../lib/format.js";
import { hasRole } from "../../state.js";

async function adminComplaints(a, n, t) {
  const e = n[0] || "aktif";
  let i = sb
    .from("complaints")
    .select("*")
    .order("created_at", {
      ascending: !1,
    })
    .limit(300);
  e === "aktif" && (i = i.not("status", "in", "(selesai,ditutup)"));
  const o = await unwrap(i);
  if (!t()) return;
  const l = {
    merah: 0,
    kuning: 1,
    hijau: 2,
  };
  o.sort(
    (c, r) =>
      (c.status === "baru" ? -1 : 0) - (r.status === "baru" ? -1 : 0) ||
      (l[c.priority] ?? -1) - (l[r.priority] ?? -1) ||
      String(c.due_at).localeCompare(String(r.due_at)),
  );
  const d = Date.now();
  a.innerHTML = `${adminHeading("Aduan sulit", "Saring setiap aduan baru dan tetapkan keutamaan. Identiti pengadu hanya dipaparkan kepada pegawai diberi kuasa.", '<button class="secondary" id="cmp-report">Laporan aduan (CSV)</button>')}
  ${tabsHtml(
    [
      ["aktif", "Aktif"],
      ["semua", "Semua"],
    ],
    e,
    "admin/aduan",
  )}
  <div class="table-scroll white-card"><table><thead><tr><th>Rujukan</th><th>Diterima</th><th>Kategori</th><th>Pengadu</th><th>Keutamaan</th><th>Tempoh</th><th>Status</th></tr></thead><tbody>
  ${
    o
      .map((c) => {
        const r =
          c.due_at &&
          new Date(c.due_at).getTime() < d &&
          !["selesai", "ditutup"].includes(c.status);
        return `<tr class="${r ? "late" : ""}"><td><button class="link" data-id="${c.id}">${esc(c.ref_code)}</button>${c.urgent_flag ? " " + tag("Ditanda segera", "bad") : ""}</td><td>${fmtDateTime(c.created_at)}</td>
    <td>${esc(LABELS.complaint_cat[c.category])}</td><td>${esc(LABELS.reporter_group[c.reporter_group] || "—")}</td><td>${c.priority ? statusTag("priority", c.priority) : tag("Belum disaring", "warn")}</td>
    <td>${c.due_at ? fmtDateTime(c.due_at) + (r ? "<br>" + tag("Lewat", "bad") : "") : "—"}</td><td>${esc(LABELS.complaint_status[c.status])}</td></tr>`;
      })
      .join("") || '<tr><td colspan="7">Tiada aduan.</td></tr>'
  }
  </tbody></table></div>`;
  const u = Object.fromEntries(o.map((c) => [c.id, c]));
  a.querySelector("tbody").onclick = (c) => {
    const r = c.target.closest("[data-id]");
    r && openComplaint(u[r.dataset.id]);
  };
  a.querySelector("#cmp-report").onclick = () => openComplaintReport();
}

/** PRD ADU-08: aduan report for a period. Contains no personal identities. */
function openComplaintReport() {
  const today = todayMYT();
  const start = today.slice(0, 8) + "01";
  const dlg = openDialog(
    "LAPORAN ADUAN",
    `<h2>Laporan aduan (CSV)</h2><p class="muted">Untuk mesyuarat AJK dan MAT. Fail tidak mengandungi nama, telefon, e-mel atau butiran aduan.</p>
    <form id="rep-form"><label for="rep-from">Dari</label><input id="rep-from" name="from" type="date" required value="${start}" max="${today}">
    <label for="rep-to">Hingga</label><input id="rep-to" name="to" type="date" required value="${today}" max="${today}">
    <button class="primary full" type="submit" style="margin-top:14px">Muat turun</button></form>`,
  );
  dlg.querySelector("#rep-form").onsubmit = async (e) => {
    e.preventDefault();
    const { from, to } = formData(e.target);
    await run(e.submitter, async () => {
      const rows = await unwrap(
        sb.from("complaints")
          .select("ref_code,created_at,category,reporter_group,urgent_flag,priority,status,due_at,screened_at,updated_at,outcome")
          .gte("created_at", from + "T00:00:00+08:00")
          .lte("created_at", to + "T23:59:59+08:00")
          .order("created_at", { ascending: true }),
      );
      const hours = (a, b) => (a && b ? ((new Date(b) - new Date(a)) / 36e5).toFixed(1) : "");
      const closed = (c) => ["selesai", "ditutup"].includes(c.status);
      downloadCsv(
        `laporan-aduan-${from}-hingga-${to}.csv`,
        ["Rujukan", "Diterima", "Kategori", "Pengadu", "Segera", "Keutamaan", "Status", "Hasil",
         "Tempoh sasaran", "Jam hingga disaring", "Jam hingga selesai", "Dalam tempoh"],
        rows.map((c) => [
          c.ref_code, fmtDateTime(c.created_at), LABELS.complaint_cat[c.category] || c.category,
          LABELS.reporter_group[c.reporter_group] || "", c.urgent_flag ? "Ya" : "Tidak",
          LABELS.priority[c.priority] || "Belum disaring", LABELS.complaint_status[c.status] || c.status,
          LABELS.outcome[c.outcome] || "", c.due_at ? fmtDateTime(c.due_at) : "",
          hours(c.created_at, c.screened_at), closed(c) ? hours(c.created_at, c.updated_at) : "",
          closed(c) && c.due_at ? (c.updated_at <= c.due_at ? "Ya" : "Tidak") : "",
        ]),
      );
      closeDialog();
      return true;
    }, `Laporan dimuat turun.`);
  };
}

async function openComplaint(a) {
  const [n, t, e, w] = await Promise.all([
      unwrap(
        sb
          .from("complaint_actions")
          .select("*")
          .eq("complaint_id", a.id)
          .order("created_at"),
      ),
      hasRole("aduan_identiti")
        ? unwrap(
            sb
              .from("complaint_contacts")
              .select("*")
              .eq("complaint_id", a.id)
              .maybeSingle(),
          )
        : Promise.resolve(null),
      adminNames(),
      unwrap(
        sb
          .from("complaint_alerts")
          .select("kind,status,recipients,sent,attempts,error,created_at")
          .eq("complaint_id", a.id)
          .order("created_at"),
      ).catch(() => []),
    ]),
    i = hasRole("aduan_penyaring", "ydp"),
    o = openDialog(
      "ADUAN SULIT",
      `<h2>${esc(a.ref_code)} · ${esc(LABELS.complaint_cat[a.category])}</h2>
  <p class="muted">Diterima ${fmtDateTime(a.created_at)}${a.incident_date ? " · Kejadian " + fmtDate(a.incident_date) : ""}${a.location ? " · " + esc(a.location) : ""}</p>
  <div class="complaint-text">${esc(a.description)}</div>
  <p class="fine">Pengadu: ${esc(LABELS.reporter_group[a.reporter_group] || "Tidak dinyatakan")}${a.outcome ? " · Hasil: " + esc(LABELS.outcome[a.outcome]) : ""}</p>
  ${hasRole("aduan_identiti") ? `<div class="detail-stat"><span>Identiti pengadu</span>${t ? `<p><b>${esc(t.name || "—")}</b> · ${esc(t.phone || "")} · ${esc(t.email || "")}<br>${esc(t.relationship || "")}</p>` : "<p>Tanpa nama</p>"}</div>` : '<p class="fine">Identiti pengadu (jika ada) hanya dipaparkan kepada pegawai yang diberi kuasa khas.</p>'}
  ${
    i
      ? `<form id="cmp-form"><label for="cmp-pri">Keutamaan</label><select id="cmp-pri" name="priority"><option value="">Belum disaring</option>${optionsHtml(LABELS.priority, a.priority)}</select>
    <label for="cmp-st">Status</label><select id="cmp-st" name="status">${optionsHtml(LABELS.complaint_status, a.status)}</select>
    <div id="cmp-out-wrap" ${["selesai", "ditutup"].includes(a.status) ? "" : "hidden"}><label for="cmp-out">Hasil (wajib apabila ditutup)</label>
    <select id="cmp-out" name="outcome"><option value="">—</option>${optionsHtml(LABELS.outcome, a.outcome)}</select></div>
    <label for="cmp-pub">Kemas kini untuk pengadu (dipaparkan di Semak status)</label><textarea id="cmp-pub" name="public_update" rows="2" maxlength="1000">${esc(a.public_update || "")}</textarea>
    <button class="primary full" type="submit" style="margin-top:14px">Simpan saringan</button></form>`
      : `<p>Keutamaan: ${a.priority ? statusTag("priority", a.priority) : "Belum disaring"} · Status: ${esc(LABELS.complaint_status[a.status])}</p>`
  }
  ${
    w && w.length
      ? `<h3 style="margin-top:20px">Makluman WhatsApp</h3>
  <ul class="detail-list">${w.map((m) => `<li><span>${fmtDateTime(m.created_at)} · ${esc(LABELS.alert_kind[m.kind] || m.kind)}</span><b>${statusTag("alert_status", m.status)} ${m.sent}/${m.recipients} penerima${m.attempts > 1 ? ` · cubaan ${m.attempts}` : ""}${m.error ? ` · ${esc(m.error)}` : ""}</b></li>`).join("")}</ul>`
      : ""
  }
  <h3 style="margin-top:20px">Log tindakan dalaman</h3>
  <ul class="detail-list">${n.map((d) => `<li><span>${fmtDateTime(d.created_at)} · ${esc(e[d.action_by] || "")}</span><b>${esc(d.note)}</b></li>`).join("") || "<li><span>Tiada tindakan direkod.</span></li>"}</ul>
  <form id="act-form"><label for="act-note">Tambah nota tindakan</label><textarea id="act-note" name="note" rows="2" required minlength="2" maxlength="2000"></textarea>
  <button class="secondary full" type="submit" style="margin-top:10px">Tambah nota</button></form>`,
    ),
    l = o.querySelector("#cmp-form");
  l &&
    (l.querySelector("#cmp-st").onchange = (ev) =>
      (l.querySelector("#cmp-out-wrap").hidden = !["selesai", "ditutup"].includes(ev.target.value)));
  (l &&
    (l.onsubmit = async (d) => {
      d.preventDefault();
      const u = formData(l);
      if (u.status === "ditutup" && !u.outcome) {
        toast("Pilih hasil sebelum menutup aduan.", "err");
        return;
      }
      (await run(
        d.submitter,
        () =>
          unwrap(
            sb
              .from("complaints")
              .update({
                priority: u.priority || null,
                status: u.status,
                public_update: u.public_update || null,
                outcome: ["selesai", "ditutup"].includes(u.status) ? u.outcome || null : null,
              })
              .eq("id", a.id),
          ),
        "Saringan disimpan.",
      )) && (closeDialog(), refresh());
    }),
    (o.querySelector("#act-form").onsubmit = async (d) => {
      d.preventDefault();
      const u = formData(d.target).note;
      (await run(
        d.submitter,
        () =>
          unwrap(
            sb.from("complaint_actions").insert({
              complaint_id: a.id,
              note: u,
            }),
          ),
        "Nota ditambah.",
      )) && openComplaint(a);
    }));
}

export { adminComplaints, openComplaint };

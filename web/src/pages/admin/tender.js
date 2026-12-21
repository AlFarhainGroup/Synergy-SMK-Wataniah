// PRD TEN-01 / 03 / 04: tender and quotation notices, results and
// conflict-of-interest declarations. Publishing a result is YDP-only (also
// enforced by the database).
import { esc, fmtDate, fmtDateTime, rm2 } from "../../lib/format.js";
import { PDF_TYPES, uploadPublicFile } from "../../lib/files.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { closeDialog, formData, openDialog, optionsHtml, statusTag, tag } from "../../lib/ui.js";
import { adminHeading, adminNames, loadProjects, myUserId, refresh, run } from "./common.js";
import { hasRole } from "../../state.js";

const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export async function adminTenders(main, _params, alive) {
  const [rows, projects, decls, names] = await Promise.all([
    unwrap(sb.from("tenders").select("*").order("created_at", { ascending: false })),
    loadProjects(),
    unwrap(sb.from("tender_declarations").select("*")).catch(() => []),
    adminNames(),
  ]);
  if (!alive()) return;
  const canEdit = hasRole("ydp", "bendahari", "setiausaha");
  const pname = Object.fromEntries(projects.map((p) => [p.id, p.name]));
  const me = myUserId();
  const now = new Date().toISOString();
  main.innerHTML = `${adminHeading("Sebut harga & tender", "Notis dan keputusan sahaja; tiada bidaan dalam talian. Keputusan diterbitkan selepas kelulusan YDP.", canEdit ? '<button class="primary" id="t-new">Sebut harga baharu</button>' : "")}
    ${rows.map((t) => {
      const mine = decls.find((d) => d.tender_id === t.id && d.user_id === me);
      const tDecls = decls.filter((d) => d.tender_id === t.id);
      const closedNow = t.status === "dibuka" && t.closing_at < now;
      return `<article class="white-card proj-admin"><div class="card-top"><div><h2>${esc(t.title)}</h2>
        <p class="fine" style="margin:4px 0 0">${esc(t.ref_no)}${t.project_id ? " · " + esc(pname[t.project_id] || "") : ""} · Tutup ${fmtDateTime(t.closing_at)}</p></div>
        <div class="actions">${statusTag("tender_status", t.status)}${closedNow ? tag("Tarikh tutup telah lepas", "warn") : ""}${t.result_published ? tag("Keputusan diterbitkan", "ok") : ""}
        ${canEdit ? `<button class="mini" data-edit="${t.id}">Ubah</button>` : ""}
        ${mine ? "" : `<button class="mini" data-decl="${t.id}">Akuan konflik</button>`}</div></div>
        ${t.awarded_vendor ? `<p>Dianugerahkan: <b>${esc(t.awarded_vendor)}</b> · ${rm2(t.awarded_amount)}${t.award_date ? " · " + fmtDate(t.award_date) : ""}</p>` : ""}
        ${tDecls.length ? `<p class="fine">Akuan: ${tDecls.map((d) => esc(names[d.user_id] || "AJK") + (d.has_conflict ? " (ada konflik)" : " (tiada)")).join(", ")}</p>` : ""}
      </article>`;
    }).join("") || '<div class="white-card"><p>Belum ada sebut harga.</p></div>'}`;
  const byId = Object.fromEntries(rows.map((t) => [t.id, t]));
  const nb = main.querySelector("#t-new");
  nb && (nb.onclick = () => openTenderForm(null, projects));
  main.onclick = (e) => {
    const b = e.target.closest("[data-edit],[data-decl]");
    if (!b) return;
    if (b.dataset.edit) openTenderForm(byId[b.dataset.edit], projects);
    if (b.dataset.decl) openDeclaration(byId[b.dataset.decl]);
  };
}

function openTenderForm(t, projects) {
  const isYdp = hasRole("ydp");
  const v = (k) => esc(t?.[k] ?? "");
  const dlg = openDialog(
    t ? "UBAH SEBUT HARGA" : "SEBUT HARGA BAHARU",
    `<h2>${esc(t?.title || "Sebut harga baharu")}</h2><form id="t-form">
    <label for="t-title">Tajuk</label><input id="t-title" name="title" required minlength="3" maxlength="200" value="${v("title")}">
    <label for="t-proj">Projek</label><select id="t-proj" name="project_id"><option value="">—</option>${projects.map((p) => `<option value="${p.id}" ${p.id === t?.project_id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
    <label for="t-scope">Skop kerja</label><textarea id="t-scope" name="scope" rows="3">${v("scope")}</textarea>
    <label for="t-how">Cara menghantar</label><input id="t-how" name="how_to_submit" maxlength="300" value="${v("how_to_submit")}">
    <label for="t-contact">Hubungi</label><input id="t-contact" name="contact" maxlength="200" value="${v("contact")}">
    <label for="t-close">Tarikh & masa tutup</label><input id="t-close" name="closing_at" type="datetime-local" required value="${toLocalInput(t?.closing_at)}">
    <label for="t-doc">Dokumen (PDF, maks 5 MB)${t?.document_path ? " · dokumen sedia ada dikekalkan" : ""}</label><input id="t-doc" name="document" type="file" accept="application/pdf">
    <label for="t-st">Status</label><select id="t-st" name="status">${optionsHtml(LABELS.tender_status, t?.status || "draf")}</select>
    <h3 style="margin-top:18px">Keputusan</h3>
    <div class="form-row"><div><label for="t-q">Sebut harga diterima</label><input id="t-q" name="quotes_received" type="number" min="0" value="${v("quotes_received")}"></div>
    <div><label for="t-date">Tarikh anugerah</label><input id="t-date" name="award_date" type="date" value="${v("award_date")}"></div></div>
    <label for="t-vendor">Pembekal dipilih</label><input id="t-vendor" name="awarded_vendor" maxlength="200" value="${v("awarded_vendor")}">
    <label for="t-amt">Amaun (RM)</label><input id="t-amt" name="awarded_amount" type="number" min="0" step="0.01" value="${v("awarded_amount")}">
    <label for="t-why">Sebab pemilihan</label><textarea id="t-why" name="award_reason" rows="2">${v("award_reason")}</textarea>
    <label class="check"><input type="checkbox" name="result_published" ${t?.result_published ? "checked" : ""} ${isYdp ? "" : "disabled"}> Terbitkan keputusan kepada umum ${isYdp ? "" : "(YDP sahaja)"}</label>
    <button class="primary full" type="submit" style="margin-top:16px">Simpan</button></form>`,
  );
  dlg.querySelector("#t-form").onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    (await run(e.submitter, async () => {
      const document_path = (await uploadPublicFile("tender", d.document, { maxMb: 5, types: PDF_TYPES })) ?? t?.document_path ?? null;
      const row = {
        title: d.title,
        project_id: d.project_id || null,
        scope: d.scope || null,
        how_to_submit: d.how_to_submit || null,
        contact: d.contact || null,
        closing_at: new Date(d.closing_at).toISOString(),
        status: d.status,
        document_path,
        quotes_received: d.quotes_received === "" ? null : Number(d.quotes_received),
        award_date: d.award_date || null,
        awarded_vendor: d.awarded_vendor || null,
        awarded_amount: d.awarded_amount === "" ? null : Number(d.awarded_amount),
        award_reason: d.award_reason || null,
      };
      if (isYdp) row.result_published = d.result_published;
      await unwrap(t ? sb.from("tenders").update(row).eq("id", t.id) : sb.from("tenders").insert(row));
    }, "Sebut harga disimpan.")) && (closeDialog(), refresh());
  };
}

function openDeclaration(t) {
  const dlg = openDialog(
    "AKUAN KONFLIK KEPENTINGAN",
    `<h2>${esc(t.title)}</h2><p class="muted">Isytiharkan jika anda, keluarga atau rakan niaga mempunyai kepentingan dengan mana-mana pembekal.</p>
    <form id="d-form"><label class="check"><input type="radio" name="conflict" value="tidak" checked> Saya tiada konflik kepentingan</label>
    <label class="check"><input type="radio" name="conflict" value="ya"> Saya ada konflik kepentingan (saya tidak akan terlibat menilai)</label>
    <label for="d-note">Catatan</label><textarea id="d-note" name="note" rows="2" maxlength="500"></textarea>
    <button class="primary full" type="submit" style="margin-top:14px">Hantar akuan</button></form>`,
  );
  dlg.querySelector("#d-form").onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    (await run(e.submitter, () => unwrap(sb.from("tender_declarations").insert({
      tender_id: t.id,
      user_id: myUserId(),
      has_conflict: d.conflict === "ya",
      note: d.note || null,
    })), "Akuan direkod.")) && (closeDialog(), refresh());
  };
}

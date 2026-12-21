import { esc, rm } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import {
  closeDialog,
  formData,
  openDialog,
  optionsHtml,
  statusTag,
  tag,
} from "../../lib/ui.js";
import { adminHeading, refresh, run } from "./common.js";
import { hasRole } from "../../state.js";

async function adminProjects(a, n, t) {
  const [e, i] = await Promise.all([
    unwrap(sb.from("projects").select("*").order("sort")),
    unwrap(sb.from("project_phases").select("*").order("phase_no")),
  ]);
  if (!t()) return;
  const o = hasRole("ydp", "setiausaha", "bendahari");
  a.innerHTML = `${adminHeading("Projek & fasa", "Kemas kini status, PIC, skop dan kemajuan. Bajet hanya boleh diubah oleh YDP atau Bendahari.", o ? '<button class="primary" id="new-p">Projek baharu</button>' : "")}
  ${e
    .map(
      (
        c,
      ) => `<article class="white-card proj-admin"><div class="card-top"><div><h2>${esc(c.name)}</h2><p class="fine" style="margin:4px 0 0">/${esc(c.slug)} · ${c.is_public ? "Awam" : "Tersembunyi"}${c.is_featured ? " · Projek utama" : ""}${c.is_fund ? " · Dana" : ""}</p></div>
    <div class="actions"><b>${rm(c.budget)}</b> ${c.budget_status === "diluluskan" ? tag("Diluluskan", "ok") : tag("Anggaran")}<button class="mini" data-edit-p="${c.id}">Ubah projek</button><button class="mini" data-mat="${c.id}">Bahan</button>${o ? `<button class="mini" data-add-ph="${c.id}">Tambah fasa</button>` : ""}</div></div>
    <p>${esc(c.status_text || "")}</p>
    ${i
      .filter((r) => r.project_id === c.id)
      .map(
        (
          r,
        ) => `<div class="phase-row"><span><b>Fasa ${r.phase_no}</b> ${esc(r.name && r.name !== "Fasa " + r.phase_no ? r.name : "")}</span>
      <span>${rm(r.budget)}</span><span>${statusTag("phase_status", r.status)}</span><span>${r.progress_pct != null ? r.progress_pct + "% " + (r.progress_verified ? "(disahkan)" : "(belum disahkan)") : "—"}</span>
      <button class="mini" data-edit-ph="${r.id}">Ubah fasa</button></div>`,
      )
      .join("")}
  </article>`,
    )
    .join("")}`;
  const l = Object.fromEntries(e.map((c) => [c.id, c])),
    d = Object.fromEntries(i.map((c) => [c.id, c])),
    u = a.querySelector("#new-p");
  (u && (u.onclick = () => openProjectForm(null, e)),
    (a.onclick = (c) => {
      const r = c.target.closest("[data-edit-p],[data-add-ph],[data-edit-ph],[data-mat]");
      r &&
        (r.dataset.editP && openProjectForm(l[r.dataset.editP], e),
        r.dataset.addPh && openPhaseForm(null, l[r.dataset.addPh], i),
        r.dataset.mat && openMaterials(l[r.dataset.mat]),
        r.dataset.editPh &&
          openPhaseForm(
            d[r.dataset.editPh],
            l[d[r.dataset.editPh].project_id],
            i,
          ));
    }));
}

function openProjectForm(a, n) {
  const t = hasRole("ydp", "bendahari"),
    e = ((a == null ? void 0 : a.scope) || []).map(
      (o) => `${o.title} :: ${o.text}`,
    ).join(`
`),
    i = openDialog(
      a ? "UBAH PROJEK" : "PROJEK BAHARU",
      `<h2>${esc((a == null ? void 0 : a.name) || "Projek baharu")}</h2><form id="p-form">
    <label for="p-name">Nama projek</label><input id="p-name" name="name" required minlength="3" maxlength="160" value="${esc((a == null ? void 0 : a.name) || "")}">
    ${a ? "" : '<label for="p-slug">Slug URL (huruf kecil, nombor, sengkang)</label><input id="p-slug" name="slug" required pattern="[a-z0-9-]{2,60}">'}
    <label for="p-pillar">Tonggak</label><select id="p-pillar" name="pillar"><option value="">—</option>${optionsHtml(LABELS.pillar, a == null ? void 0 : a.pillar)}</select>
    <label for="p-prio">Label keutamaan</label><input id="p-prio" name="priority_label" maxlength="60" value="${esc((a == null ? void 0 : a.priority_label) || "")}">
    <label for="p-sum">Ringkasan</label><input id="p-sum" name="summary" maxlength="300" value="${esc((a == null ? void 0 : a.summary) || "")}">
    <label for="p-desc">Penerangan</label><textarea id="p-desc" name="description" rows="3">${esc((a == null ? void 0 : a.description) || "")}</textarea>
    <label for="p-cat">Jenis projek</label><select id="p-cat" name="category"><option value="">—</option>${optionsHtml(LABELS.project_category, a == null ? void 0 : a.category)}</select>
    <label for="p-spec">Spesifikasi</label><textarea id="p-spec" name="specifications" rows="3">${esc((a == null ? void 0 : a.specifications) ?? "")}</textarea>
    <label for="p-man">Tenaga kerja (kontraktor / sukarelawan / bilangan pekerja)</label><input id="p-man" name="manpower" maxlength="300" value="${esc((a == null ? void 0 : a.manpower) ?? "")}">
    <div class="form-row"><div><label for="p-start">Tarikh mula</label><input id="p-start" name="start_date" type="date" value="${esc((a == null ? void 0 : a.start_date) ?? "")}"></div>
    <div><label for="p-dur">Tempoh (hari)</label><input id="p-dur" name="duration_days" type="number" min="1" max="3650" value="${esc((a == null ? void 0 : a.duration_days) ?? "")}"></div></div>
    <label for="p-status">Status (paparan awam)</label><input id="p-status" name="status_text" maxlength="200" value="${esc((a == null ? void 0 : a.status_text) || "")}">
    <label for="p-pic">PIC</label><input id="p-pic" name="pic_text" maxlength="200" value="${esc((a == null ? void 0 : a.pic_text) || "")}">
    <label for="p-blabel">Label bajet</label><input id="p-blabel" name="budget_label" maxlength="80" value="${esc((a == null ? void 0 : a.budget_label) || "")}">
    <label for="p-budget">Bajet (RM) ${t ? "" : "· YDP/Bendahari sahaja"}</label><input id="p-budget" name="budget" type="number" min="0" step="0.01" value="${esc((a == null ? void 0 : a.budget) ?? 0)}" ${t ? "" : "disabled"}>
    <label for="p-bst">Status bajet</label><select id="p-bst" name="budget_status" ${t ? "" : "disabled"}><option value="anggaran" ${(a == null ? void 0 : a.budget_status) !== "diluluskan" ? "selected" : ""}>Anggaran</option><option value="diluluskan" ${(a == null ? void 0 : a.budget_status) === "diluluskan" ? "selected" : ""}>Diluluskan AJK</option></select>
    <label for="p-scope">Skop (satu baris setiap item: Tajuk :: penerangan)</label><textarea id="p-scope" name="scope" rows="4">${esc(e)}</textarea>
    <label for="p-sort">Susunan</label><input id="p-sort" name="sort" type="number" value="${esc((a == null ? void 0 : a.sort) ?? n.length + 1)}">
    <label class="check"><input type="checkbox" name="is_public" ${(a == null ? void 0 : a.is_public) !== !1 ? "checked" : ""}> Papar kepada umum</label>
    <label class="check"><input type="checkbox" name="is_featured" ${a != null && a.is_featured ? "checked" : ""}> Projek utama (menu "Projek tandas")</label>
    <label class="check"><input type="checkbox" name="is_fund" ${a != null && a.is_fund ? "checked" : ""}> Dana terbuka (tiada sasaran)</label>
    <button class="primary full" type="submit" style="margin-top:16px">Simpan</button></form>`,
    );
  i.querySelector("#p-form").onsubmit = async (o) => {
    o.preventDefault();
    const l = formData(o.target),
      d = (l.scope || "")
        .split(
          `
`,
        )
        .map((r) => r.split("::"))
        .filter((r) => {
          var k;
          return (k = r[0]) == null ? void 0 : k.trim();
        })
        .map(([r, ...k]) => ({
          title: r.trim(),
          text: k.join("::").trim(),
        })),
      u = {
        name: l.name,
        pillar: l.pillar || null,
        priority_label: l.priority_label || null,
        summary: l.summary || null,
        description: l.description || null,
        category: l.category || null,
        specifications: l.specifications || null,
        manpower: l.manpower || null,
        start_date: l.start_date || null,
        duration_days: l.duration_days ? Number(l.duration_days) : null,
        status_text: l.status_text || null,
        pic_text: l.pic_text || null,
        budget_label: l.budget_label || null,
        scope: d,
        sort: Number(l.sort) || 0,
        is_public: l.is_public,
        is_featured: l.is_featured,
        is_fund: l.is_fund,
      };
    (t &&
      ((u.budget = Number(l.budget) || 0), (u.budget_status = l.budget_status)),
      (await run(
        o.submitter,
        async () => {
          (l.is_featured &&
            (await unwrap(
              sb
                .from("projects")
                .update({
                  is_featured: !1,
                })
                .neq(
                  "id",
                  (a == null ? void 0 : a.id) ||
                    "00000000-0000-0000-0000-000000000000",
                )
                .eq("is_featured", !0),
            )),
            a
              ? await unwrap(sb.from("projects").update(u).eq("id", a.id))
              : await unwrap(
                  sb.from("projects").insert({
                    ...u,
                    slug: l.slug,
                  }),
                ));
        },
        "Projek disimpan.",
      )) && (closeDialog(), refresh()));
  };
}

function openPhaseForm(a, n, t) {
  const e = hasRole("ydp", "bendahari"),
    i = hasRole("ydp", "bendahari"),
    o =
      Math.max(
        0,
        ...t.filter((d) => d.project_id === n.id).map((d) => d.phase_no),
      ) + 1,
    l = openDialog(
      a ? "UBAH FASA" : "FASA BAHARU",
      `<h2>${esc(n.name)} · Fasa ${(a == null ? void 0 : a.phase_no) || o}</h2><form id="ph-form">
    <label for="ph-name">Nama fasa</label><input id="ph-name" name="name" maxlength="120" value="${esc((a == null ? void 0 : a.name) || "Fasa " + o)}">
    <label for="ph-status">Status</label><select id="ph-status" name="status">${optionsHtml(LABELS.phase_status, (a == null ? void 0 : a.status) || "cadangan")}</select>
    <label for="ph-pct">Kemajuan fizikal (%) — kosongkan jika tiada maklumat</label><input id="ph-pct" name="progress_pct" type="number" min="0" max="100" value="${esc((a == null ? void 0 : a.progress_pct) ?? "")}">
    <label class="check"><input type="checkbox" name="progress_verified" ${a != null && a.progress_verified ? "checked" : ""} ${i ? "" : "disabled"}> Kemajuan telah disahkan (lawatan tapak / dokumen)</label>
    <label for="ph-desc">Penerangan</label><textarea id="ph-desc" name="description" rows="3">${esc((a == null ? void 0 : a.description) || "")}</textarea>
    <label for="ph-pic">PIC</label><input id="ph-pic" name="pic_text" maxlength="200" value="${esc((a == null ? void 0 : a.pic_text) || "")}">
    <label for="ph-man">Tenaga kerja</label><input id="ph-man" name="manpower" maxlength="300" value="${esc((a == null ? void 0 : a.manpower) ?? "")}">
    <div class="form-row"><div><label for="ph-start">Tarikh mula</label><input id="ph-start" name="start_date" type="date" value="${esc((a == null ? void 0 : a.start_date) ?? "")}"></div>
    <div><label for="ph-dur">Tempoh (hari)</label><input id="ph-dur" name="duration_days" type="number" min="1" max="3650" value="${esc((a == null ? void 0 : a.duration_days) ?? "")}"></div></div>
    <label for="ph-date">Tarikh sasaran</label><input id="ph-date" name="target_date" type="date" value="${esc((a == null ? void 0 : a.target_date) || "")}">
    <label for="ph-budget">Bajet fasa (RM) ${e ? "" : "· YDP/Bendahari sahaja"}</label><input id="ph-budget" name="budget" type="number" min="0" step="0.01" value="${esc((a == null ? void 0 : a.budget) ?? 0)}" ${e ? "" : "disabled"}>
    <button class="primary full" type="submit" style="margin-top:16px">Simpan</button></form>`,
    );
  l.querySelector("#ph-form").onsubmit = async (d) => {
    d.preventDefault();
    const u = formData(d.target),
      c = {
        name: u.name || null,
        status: u.status,
        progress_pct: u.progress_pct === "" ? null : Number(u.progress_pct),
        description: u.description || null,
        pic_text: u.pic_text || null,
        target_date: u.target_date || null,
        manpower: u.manpower || null,
        start_date: u.start_date || null,
        duration_days: u.duration_days ? Number(u.duration_days) : null,
      };
    (i && (c.progress_verified = u.progress_verified),
      e && (c.budget = Number(u.budget) || 0),
      (await run(
        d.submitter,
        () =>
          unwrap(
            a
              ? sb.from("project_phases").update(c).eq("id", a.id)
              : sb.from("project_phases").insert({
                  ...c,
                  project_id: n.id,
                  phase_no: o,
                }),
          ),
        "Fasa disimpan.",
      )) && (closeDialog(), refresh()));
  };
}

/** PRD PRJ-02: materials list per project (item, quantity, unit, estimated cost). */
async function openMaterials(project) {
  const canEdit = hasRole("ydp", "setiausaha", "bendahari", "pic");
  const rows = await unwrap(sb.from("project_materials").select("*").eq("project_id", project.id).order("sort"));
  const total = rows.reduce((t, m) => t + Number(m.estimated_cost || 0), 0);
  const dlg = openDialog(
    "BAHAN PROJEK",
    `<h2>${esc(project.name)}</h2>
    <div class="table-scroll"><table><thead><tr><th>Bahan</th><th class="right">Kuantiti</th><th class="right">Anggaran</th><th></th></tr></thead><tbody>
    ${rows.map((m) => `<tr><td>${esc(m.item)}</td><td class="right">${m.quantity ?? "—"} ${esc(m.unit || "")}</td><td class="right">${m.estimated_cost != null ? rm(m.estimated_cost) : "—"}</td>
      <td>${canEdit ? `<button class="mini danger" data-del="${m.id}">Padam</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="4">Belum ada bahan.</td></tr>'}
    </tbody><tfoot><tr><th>Jumlah</th><th></th><th class="right">${rm(total)}</th><th></th></tr></tfoot></table></div>
    ${canEdit ? `<form id="mat-form"><h3 style="margin-top:16px">Tambah bahan</h3>
      <label for="m-item">Bahan</label><input id="m-item" name="item" required minlength="2" maxlength="160">
      <div class="form-row"><div><label for="m-qty">Kuantiti</label><input id="m-qty" name="quantity" type="number" min="0.01" step="0.01"></div>
      <div><label for="m-unit">Unit</label><input id="m-unit" name="unit" maxlength="20" placeholder="unit, m², set"></div>
      <div><label for="m-cost">Anggaran kos (RM)</label><input id="m-cost" name="estimated_cost" type="number" min="0" step="0.01"></div></div>
      <button class="primary full" type="submit" style="margin-top:12px">Tambah</button></form>` : ""}`,
  );
  const form = dlg.querySelector("#mat-form");
  form &&
    (form.onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(form);
      (await run(e.submitter, () => unwrap(sb.from("project_materials").insert({
        project_id: project.id,
        item: d.item,
        quantity: d.quantity ? Number(d.quantity) : null,
        unit: d.unit || null,
        estimated_cost: d.estimated_cost ? Number(d.estimated_cost) : null,
        sort: rows.length + 1,
      })), "Bahan ditambah.")) && openMaterials(project);
    });
  dlg.querySelector("tbody").onclick = async (e) => {
    const b = e.target.closest("[data-del]");
    if (!b) return;
    (await run(b, () => unwrap(sb.from("project_materials").delete().eq("id", b.dataset.del)), "Bahan dipadam.")) &&
      openMaterials(project);
  };
}

export { adminProjects, openProjectForm, openPhaseForm, openMaterials };

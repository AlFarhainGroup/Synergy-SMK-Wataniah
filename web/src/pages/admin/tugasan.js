import { esc, fmtDate } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import {
  askConfirm,
  closeDialog,
  formData,
  openDialog,
  optionsHtml,
  statusTag,
} from "../../lib/ui.js";
import {
  adminHeading,
  loadProjects,
  refresh,
  run,
  tabsHtml,
} from "./common.js";
import { hasRole } from "../../state.js";

async function adminTasks(a, n, t) {
  const e = n[0] || "mat",
    [i, o] = await Promise.all([
      unwrap(sb.from("tasks").select("*").eq("module", e).order("sort")),
      loadProjects(),
    ]);
  if (!t()) return;
  const l = Object.fromEntries(o.map((r) => [r.id, r.name])),
    d = hasRole("ydp", "setiausaha") || (e === "projek" && hasRole("pic"));
  a.innerHTML = `${adminHeading("Tugasan & MAT", "Senarai persediaan MAT, pengesahan pentadbir dan tindakan projek.", d ? '<button class="primary" id="new-t">Tambah tugasan</button>' : "")}
  ${tabsHtml(
    [
      ["mat", "MAT 2027"],
      ["pengesahan", "Pengesahan pentadbir"],
      ["projek", "Tindakan projek"],
    ],
    e,
    "admin/tugasan",
  )}
  <div class="table-scroll white-card"><table><thead><tr><th>#</th><th>Tugasan</th>${e === "projek" ? "<th>Projek</th>" : ""}<th>PIC</th><th>Tarikh sasaran</th><th>Status</th><th></th></tr></thead><tbody>
  ${
    i
      .map(
        (
          r,
        ) => `<tr><td>${r.sort}</td><td><b>${esc(r.title)}</b><br><small>${esc(r.status_label || "")}${r.is_public ? "" : " · tersembunyi"}</small></td>${e === "projek" ? `<td>${esc(l[r.project_id] || "")}</td>` : ""}
  <td>${esc(r.pic_text || "—")}</td><td>${fmtDate(r.due_date)}</td><td>${statusTag("task_status", r.status)}</td><td class="acts">${d ? `<button class="mini" data-edit="${r.id}">Ubah</button><button class="mini danger" data-del="${r.id}">Padam</button>` : ""}</td></tr>`,
      )
      .join("") || '<tr><td colspan="7">Tiada tugasan.</td></tr>'
  }
  </tbody></table></div>`;
  const u = Object.fromEntries(i.map((r) => [r.id, r])),
    c = a.querySelector("#new-t");
  (c && (c.onclick = () => openTaskForm(null, e, o, i.length + 1)),
    (a.querySelector("tbody").onclick = async (r) => {
      const k = r.target.closest("[data-edit],[data-del]");
      if (!k) return;
      if (k.dataset.edit) return openTaskForm(u[k.dataset.edit], e, o);
      const b = u[k.dataset.del];
      (await askConfirm("Padam tugasan?", b.title, {
        okLabel: "Padam",
        danger: !0,
      })) &&
        (await run(
          k,
          () => unwrap(sb.from("tasks").delete().eq("id", b.id)),
          "Dipadam.",
        )) &&
        refresh();
    }));
}

function openTaskForm(a, n, t, e = 1) {
  const i = openDialog(
    a ? "UBAH TUGASAN" : "TUGASAN BAHARU",
    `<h2>${esc((a == null ? void 0 : a.title) || "Tugasan baharu")}</h2><form id="t-form">
    ${n === "projek" ? `<label for="t-proj">Projek</label><select id="t-proj" name="project_id" required>${t.map((o) => `<option value="${o.id}" ${(a == null ? void 0 : a.project_id) === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>` : ""}
    <label for="t-title">Tajuk</label><input id="t-title" name="title" required maxlength="160" value="${esc((a == null ? void 0 : a.title) || "")}">
    <label for="t-desc">Penerangan</label><textarea id="t-desc" name="description" rows="3">${esc((a == null ? void 0 : a.description) || "")}</textarea>
    <label for="t-pic">PIC</label><input id="t-pic" name="pic_text" maxlength="200" value="${esc((a == null ? void 0 : a.pic_text) || "")}">
    <label for="t-due">Tarikh sasaran</label><input id="t-due" name="due_date" type="date" value="${esc((a == null ? void 0 : a.due_date) || "")}">
    <label for="t-status">Status</label><select id="t-status" name="status">${optionsHtml(LABELS.task_status, (a == null ? void 0 : a.status) || "belum_mula")}</select>
    <label for="t-label">Label paparan</label><input id="t-label" name="status_label" maxlength="60" value="${esc((a == null ? void 0 : a.status_label) || "")}" placeholder="Contoh: Untuk keputusan AJK">
    <label for="t-sort">Susunan</label><input id="t-sort" name="sort" type="number" value="${esc((a == null ? void 0 : a.sort) ?? e)}">
    <label class="check"><input type="checkbox" name="is_public" ${(a == null ? void 0 : a.is_public) !== !1 ? "checked" : ""}> Papar kepada umum</label>
    <button class="primary full" type="submit" style="margin-top:16px">Simpan</button></form>`,
  );
  i.querySelector("#t-form").onsubmit = async (o) => {
    o.preventDefault();
    const l = formData(o.target),
      d = {
        module: n,
        title: l.title,
        description: l.description || null,
        pic_text: l.pic_text || null,
        due_date: l.due_date || null,
        status: l.status,
        status_label: l.status_label || null,
        sort: Number(l.sort) || 0,
        is_public: l.is_public,
        project_id: n === "projek" ? l.project_id : null,
      };
    (await run(
      o.submitter,
      () =>
        unwrap(
          a
            ? sb.from("tasks").update(d).eq("id", a.id)
            : sb.from("tasks").insert(d),
        ),
      "Tugasan disimpan.",
    )) && (closeDialog(), refresh());
  };
}

export { adminTasks, openTaskForm };

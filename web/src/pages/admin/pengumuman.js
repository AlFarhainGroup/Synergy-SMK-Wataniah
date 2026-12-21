// PRD ANN-01 / 02 / 04 / 05: create, schedule, pin and archive announcements: event posters,
// seminars, meeting schedules, programmes and notices. Superadmin, YDP and Setiausaha manage them.
import { esc, fmtDateTime } from "../../lib/format.js";
import { IMAGE_TYPES, PDF_TYPES, uploadPublicFile } from "../../lib/files.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { askConfirm, closeDialog, formData, openDialog, optionsHtml, statusTag, tag } from "../../lib/ui.js";
import { adminHeading, refresh, run, tabsHtml } from "./common.js";
import { hasRole } from "../../state.js";

export const ANN_EDITORS = ["superadmin", "setiausaha", "ydp"];

// Quick-add buttons: [category, label]
const QUICK = [
  ["poster", "Poster acara"],
  ["mesyuarat", "Jadual mesyuarat"],
  ["seminar", "Seminar / bengkel"],
  ["program", "Program"],
  ["makluman", "Makluman"],
];

// <input type="datetime-local"> works in local time; the app's users are in Malaysia.
const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);

// Remove a public file once no announcement uses it any more (copies may share files).
async function removeIfUnused(path) {
  if (!path) return;
  try {
    const { count } = await sb.from("announcements").select("id", { count: "exact", head: true }).or(`image_path.eq."${path}",attachment_path.eq."${path}"`);
    if (!count) await sb.storage.from("awam").remove([path]);
  } catch {
    // best effort: an unused file left behind is harmless
  }
}

export async function adminAnnouncements(main, params, alive) {
  const tab = params[0] || "semua";
  let q = sb.from("announcements").select("*").order("created_at", { ascending: false }).limit(200);
  if (tab !== "semua") q = q.eq("status", tab);
  const rows = await unwrap(q);
  if (!alive()) return;
  const canEdit = hasRole(...ANN_EDITORS);
  const now = new Date().toISOString();
  main.innerHTML = `${adminHeading(
    "Pengumuman & program",
    "Poster acara, jadual mesyuarat, seminar, program dan makluman. Draf tidak dipaparkan kepada umum; pengumuman berjadual muncul pada masanya.",
    canEdit ? '<button class="primary" id="ann-new">Pengumuman baharu</button>' : "",
  )}
    ${canEdit ? `<div class="actions ann-quick" style="margin:0 0 14px">${QUICK.map(([c, t]) => `<button class="secondary mini" type="button" data-new="${c}">+ ${esc(t)}</button>`).join("")}</div>` : ""}
    ${tabsHtml([["semua", "Semua"], ["draf", "Draf"], ["diterbitkan", "Diterbitkan"], ["diarkib", "Diarkib"]], tab, "admin/pengumuman")}
    <div class="table-scroll white-card"><table><thead><tr><th>Tajuk</th><th>Kategori</th><th>Status</th><th>Terbit</th><th>Acara</th><th></th></tr></thead><tbody>
    ${rows.map((a) => `<tr><td><b>${esc(a.title)}</b>${a.pinned_until && a.pinned_until > now ? " " + tag("Disemat", "warn") : ""}${a.image_path ? ' <span class="fine" title="Ada gambar / poster">🖼</span>' : ""}${a.attachment_path ? ' <span class="fine" title="Ada lampiran PDF">📎</span>' : ""}</td>
      <td>${esc(LABELS.ann_category[a.category] || a.category)}</td>
      <td>${statusTag("ann_status", a.status)}${a.status === "diterbitkan" && a.publish_at > now ? "<br>" + tag("Berjadual", "info") : ""}</td>
      <td>${a.publish_at ? fmtDateTime(a.publish_at) : "Segera"}</td><td>${a.event_start ? fmtDateTime(a.event_start) : "—"}</td>
      <td class="acts">${canEdit ? `<button class="mini" data-edit="${a.id}">Ubah</button><button class="mini" data-copy="${a.id}" title="Salin sebagai draf baharu, contohnya untuk mesyuarat berikutnya">Salin</button><button class="mini danger" data-del="${a.id}">Padam</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="6">Tiada pengumuman.</td></tr>'}
    </tbody></table></div>`;
  const byId = Object.fromEntries(rows.map((a) => [a.id, a]));
  const btn = main.querySelector("#ann-new");
  btn && (btn.onclick = () => openAnnouncementForm(null));
  main.querySelectorAll("[data-new]").forEach((b) => (b.onclick = () => openAnnouncementForm(null, { category: b.dataset.new })));
  main.querySelector("tbody").onclick = async (e) => {
    const b = e.target.closest("[data-edit],[data-copy],[data-del]");
    if (!b) return;
    if (b.dataset.edit) return openAnnouncementForm(byId[b.dataset.edit]);
    if (b.dataset.copy) return openAnnouncementForm(null, { from: byId[b.dataset.copy] });
    const a = byId[b.dataset.del];
    if (!(await askConfirm("Padam pengumuman?", `"${a.title}" akan dipadam bersama gambar dan lampirannya. Pilih "Diarkib" jika mahu menyimpannya.`, { okLabel: "Padam", danger: true }))) return;
    (await run(b, async () => {
      await unwrap(sb.from("announcements").delete().eq("id", a.id));
      await removeIfUnused(a.image_path);
      await removeIfUnused(a.attachment_path);
    }, "Pengumuman dipadam.")) && refresh();
  };
}

/** Edit `a`, or create a new one (optionally a copy of `opts.from`, or with `opts.category`). */
function openAnnouncementForm(a, opts = {}) {
  const src = a || opts.from || null;
  const copy = !a && !!opts.from;
  const v = (k) => esc(src?.[k] ?? "");
  const category = src?.category || opts.category || "makluman";
  const title = copy ? `${src.title} (salinan)` : src?.title || "";
  const heading = a ? "UBAH PENGUMUMAN" : copy ? "SALIN PENGUMUMAN" : "PENGUMUMAN BAHARU";
  const dlg = openDialog(
    heading,
    `<h2>${esc(a?.title || (copy ? "Salinan: " + src.title : LABELS.ann_category[category] || "Pengumuman baharu"))}</h2>
    ${copy ? '<p class="fine">Salinan disimpan sebagai draf. Kemas kini tarikh, masa dan tempat sebelum diterbitkan.</p>' : ""}
    <form id="ann-form">
    <label for="a-title">Tajuk</label><input id="a-title" name="title" required minlength="3" maxlength="200" value="${esc(title)}">
    <label for="a-cat">Kategori</label><select id="a-cat" name="category" required>${optionsHtml(LABELS.ann_category, category)}</select>
    <label for="a-sum">Ringkasan (dipaparkan dalam senarai dan pratonton WhatsApp)</label><input id="a-sum" name="summary" maxlength="300" value="${v("summary")}">
    <label for="a-body">Kandungan</label><textarea id="a-body" name="body" rows="6">${v("body")}</textarea>
    <div class="form-row"><div><label for="a-es">Acara / mesyuarat bermula (pilihan)</label><input id="a-es" name="event_start" type="datetime-local" value="${copy ? "" : toLocalInput(src?.event_start)}"></div>
    <div><label for="a-ee">Tamat</label><input id="a-ee" name="event_end" type="datetime-local" value="${copy ? "" : toLocalInput(src?.event_end)}"></div></div>
    <label for="a-venue">Tempat</label><input id="a-venue" name="venue" maxlength="200" value="${v("venue")}">
    <label for="a-img">Gambar / poster (JPG, PNG atau WebP, maks 5 MB)${src?.image_path ? " · gambar sedia ada dikekalkan jika tiada fail baharu" : ""}</label><input id="a-img" name="image" type="file" accept="image/jpeg,image/png,image/webp">
    ${src?.image_path ? '<label class="check"><input type="checkbox" name="drop_image"> Buang gambar sedia ada</label>' : ""}
    <label for="a-pdf">Lampiran: atur cara, agenda atau minit (PDF, maks 5 MB)${src?.attachment_path ? " · lampiran sedia ada dikekalkan" : ""}</label><input id="a-pdf" name="attachment" type="file" accept="application/pdf">
    ${src?.attachment_path ? '<label class="check"><input type="checkbox" name="drop_attachment"> Buang lampiran sedia ada</label>' : ""}
    <label for="a-st">Status</label><select id="a-st" name="status">${optionsHtml(LABELS.ann_status, copy ? "draf" : src?.status || "draf")}</select>
    <div class="form-row"><div><label for="a-pub">Terbit pada (kosongkan = segera)</label><input id="a-pub" name="publish_at" type="datetime-local" value="${copy ? "" : toLocalInput(src?.publish_at)}"></div>
    <div><label for="a-pin">Semat di papan utama sehingga</label><input id="a-pin" name="pinned_until" type="datetime-local" value="${copy ? "" : toLocalInput(src?.pinned_until)}"></div></div>
    <button class="primary full" type="submit" style="margin-top:16px">Simpan</button></form>`,
  );
  dlg.querySelector("#ann-form").onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    const oldImage = src?.image_path || null,
      oldPdf = src?.attachment_path || null;
    (await run(e.submitter, async () => {
      const newImage = await uploadPublicFile("pengumuman", d.image, { maxMb: 5, types: IMAGE_TYPES });
      const newPdf = await uploadPublicFile("pengumuman", d.attachment, { maxMb: 5, types: PDF_TYPES });
      const image_path = newImage ?? (d.drop_image ? null : oldImage);
      const attachment_path = newPdf ?? (d.drop_attachment ? null : oldPdf);
      const row = {
        title: d.title,
        category: d.category,
        summary: d.summary || null,
        body: d.body || null,
        event_start: fromLocalInput(d.event_start),
        event_end: fromLocalInput(d.event_end),
        venue: d.venue || null,
        status: d.status,
        publish_at: fromLocalInput(d.publish_at),
        pinned_until: fromLocalInput(d.pinned_until),
        image_path,
        attachment_path,
      };
      if (row.event_end && row.event_start && row.event_end < row.event_start) throw new Error("Masa tamat sebelum masa mula.");
      // Only one pinned announcement at a time (ANN-05).
      if (row.pinned_until) {
        await unwrap(sb.from("announcements").update({ pinned_until: null }).neq("id", a?.id || "00000000-0000-0000-0000-000000000000").gte("pinned_until", new Date().toISOString()));
      }
      await unwrap(a ? sb.from("announcements").update(row).eq("id", a.id) : sb.from("announcements").insert(row));
      // Files replaced or removed while editing are deleted once nothing else uses them.
      if (a && oldImage && oldImage !== image_path) await removeIfUnused(oldImage);
      if (a && oldPdf && oldPdf !== attachment_path) await removeIfUnused(oldPdf);
    }, "Pengumuman disimpan.")) && (closeDialog(), refresh());
  };
}

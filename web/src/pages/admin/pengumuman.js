// PRD ANN-01 / 02 / 04 / 05: create, schedule, pin and archive announcements.
import { esc, fmtDateTime } from "../../lib/format.js";
import { IMAGE_TYPES, PDF_TYPES, uploadPublicFile } from "../../lib/files.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { askConfirm, closeDialog, formData, openDialog, optionsHtml, statusTag, tag } from "../../lib/ui.js";
import { adminHeading, refresh, run, tabsHtml } from "./common.js";
import { hasRole } from "../../state.js";

// <input type="datetime-local"> works in local time; the app's users are in Malaysia.
const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);

export async function adminAnnouncements(main, params, alive) {
  const tab = params[0] || "semua";
  let q = sb.from("announcements").select("*").order("created_at", { ascending: false }).limit(200);
  if (tab !== "semua") q = q.eq("status", tab);
  const rows = await unwrap(q);
  if (!alive()) return;
  const canEdit = hasRole("setiausaha", "ydp");
  const now = new Date().toISOString();
  main.innerHTML = `${adminHeading("Pengumuman & program", "Makluman, mesyuarat, program dan kempen. Draf tidak dipaparkan kepada umum; pengumuman berjadual muncul pada masanya.", canEdit ? '<button class="primary" id="ann-new">Pengumuman baharu</button>' : "")}
    ${tabsHtml([["semua", "Semua"], ["draf", "Draf"], ["diterbitkan", "Diterbitkan"], ["diarkib", "Diarkib"]], tab, "admin/pengumuman")}
    <div class="table-scroll white-card"><table><thead><tr><th>Tajuk</th><th>Kategori</th><th>Status</th><th>Terbit</th><th>Acara</th><th></th></tr></thead><tbody>
    ${rows.map((a) => `<tr><td><b>${esc(a.title)}</b>${a.pinned_until && a.pinned_until > now ? " " + tag("Disemat", "warn") : ""}</td>
      <td>${esc(LABELS.ann_category[a.category] || a.category)}</td>
      <td>${statusTag("ann_status", a.status)}${a.status === "diterbitkan" && a.publish_at > now ? "<br>" + tag("Berjadual", "info") : ""}</td>
      <td>${a.publish_at ? fmtDateTime(a.publish_at) : "Segera"}</td><td>${a.event_start ? fmtDateTime(a.event_start) : "—"}</td>
      <td class="acts">${canEdit ? `<button class="mini" data-edit="${a.id}">Ubah</button><button class="mini danger" data-del="${a.id}">Padam</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="6">Tiada pengumuman.</td></tr>'}
    </tbody></table></div>`;
  const byId = Object.fromEntries(rows.map((a) => [a.id, a]));
  const btn = main.querySelector("#ann-new");
  btn && (btn.onclick = () => openAnnouncementForm(null));
  main.querySelector("tbody").onclick = async (e) => {
    const b = e.target.closest("[data-edit],[data-del]");
    if (!b) return;
    if (b.dataset.edit) return openAnnouncementForm(byId[b.dataset.edit]);
    const a = byId[b.dataset.del];
    if (!(await askConfirm("Padam pengumuman?", `"${a.title}" akan dipadam. Pilih "Diarkib" jika mahu menyimpannya.`, { okLabel: "Padam", danger: true }))) return;
    (await run(b, () => unwrap(sb.from("announcements").delete().eq("id", a.id)), "Pengumuman dipadam.")) && refresh();
  };
}

function openAnnouncementForm(a) {
  const v = (k) => esc(a?.[k] ?? "");
  const dlg = openDialog(
    a ? "UBAH PENGUMUMAN" : "PENGUMUMAN BAHARU",
    `<h2>${esc(a?.title || "Pengumuman baharu")}</h2><form id="ann-form">
    <label for="a-title">Tajuk</label><input id="a-title" name="title" required minlength="3" maxlength="200" value="${v("title")}">
    <label for="a-cat">Kategori</label><select id="a-cat" name="category" required>${optionsHtml(LABELS.ann_category, a?.category || "makluman")}</select>
    <label for="a-sum">Ringkasan (dipaparkan dalam senarai dan pratonton WhatsApp)</label><input id="a-sum" name="summary" maxlength="300" value="${v("summary")}">
    <label for="a-body">Kandungan</label><textarea id="a-body" name="body" rows="6">${v("body")}</textarea>
    <div class="form-row"><div><label for="a-es">Acara bermula (pilihan)</label><input id="a-es" name="event_start" type="datetime-local" value="${toLocalInput(a?.event_start)}"></div>
    <div><label for="a-ee">Acara tamat</label><input id="a-ee" name="event_end" type="datetime-local" value="${toLocalInput(a?.event_end)}"></div></div>
    <label for="a-venue">Tempat</label><input id="a-venue" name="venue" maxlength="200" value="${v("venue")}">
    <label for="a-img">Gambar (JPG/PNG, maks 2 MB)${a?.image_path ? " · gambar sedia ada dikekalkan jika tiada fail baharu" : ""}</label><input id="a-img" name="image" type="file" accept="image/jpeg,image/png,image/webp">
    <label for="a-pdf">Lampiran / atur cara tentatif (PDF, maks 5 MB)${a?.attachment_path ? " · lampiran sedia ada dikekalkan" : ""}</label><input id="a-pdf" name="attachment" type="file" accept="application/pdf">
    <label for="a-st">Status</label><select id="a-st" name="status">${optionsHtml(LABELS.ann_status, a?.status || "draf")}</select>
    <div class="form-row"><div><label for="a-pub">Terbit pada (kosongkan = segera)</label><input id="a-pub" name="publish_at" type="datetime-local" value="${toLocalInput(a?.publish_at)}"></div>
    <div><label for="a-pin">Semat di papan utama sehingga</label><input id="a-pin" name="pinned_until" type="datetime-local" value="${toLocalInput(a?.pinned_until)}"></div></div>
    <button class="primary full" type="submit" style="margin-top:16px">Simpan</button></form>`,
  );
  dlg.querySelector("#ann-form").onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    (await run(e.submitter, async () => {
      const image_path = (await uploadPublicFile("pengumuman", d.image, { maxMb: 2, types: IMAGE_TYPES })) ?? a?.image_path ?? null;
      const attachment_path = (await uploadPublicFile("pengumuman", d.attachment, { maxMb: 5, types: PDF_TYPES })) ?? a?.attachment_path ?? null;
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
    }, "Pengumuman disimpan.")) && (closeDialog(), refresh());
  };
}

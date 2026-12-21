// PRD ANN-03 / ANN-04: public announcements, events and tentative programme.
import { esc, fmtDate, fmtDateTime } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { publicUrl, sb, unwrap } from "../../lib/supabase.js";
import { tag } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";

export const loadAnnouncements = () =>
  unwrap(sb.from("public_announcements").select("*").order("published_at", { ascending: false }).limit(100));

const shareLink = (a) => {
  const url = location.origin + location.pathname + "#pengumuman/" + a.id;
  return "https://wa.me/?text=" + encodeURIComponent(`${a.title}\n${url}`);
};

const whenHtml = (a) =>
  a.event_start
    ? `<p class="ann-when">📅 ${fmtDateTime(a.event_start)}${a.event_end ? " – " + fmtDateTime(a.event_end) : ""}${a.venue ? " · " + esc(a.venue) : ""}</p>`
    : "";

function cardHtml(a) {
  return `<article class="white-card ann-card${a.pinned ? " pinned" : ""}">
    <div class="ann-meta">${tag(LABELS.ann_category[a.category] || a.category, a.category === "mesyuarat" ? "info" : "")}
      ${a.pinned ? tag("Penting", "warn") : ""}<small>${fmtDate(a.published_at)}</small></div>
    <h3><a href="#pengumuman/${esc(a.id)}">${esc(a.title)}</a></h3>
    ${a.summary ? `<p>${esc(a.summary)}</p>` : ""}${whenHtml(a)}
  </article>`;
}

/** Dashboard block: pinned first, then the latest three (DSH-03, ANN-05). */
export function announcementsPreviewHtml(list) {
  if (!list.length) return "";
  const sorted = [...list].sort((x, y) => (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0));
  return `<div class="section-heading"><div><h2>Pengumuman terkini</h2><p>Makluman sekolah, mesyuarat, program dan kempen sumbangan.</p></div>
    <button class="text-button" data-go="pengumuman">Lihat semua</button></div>
    <div class="ann-grid">${sorted.slice(0, 3).map(cardHtml).join("")}</div>`;
}

/** Dashboard block: next events (ANN-04). */
export function upcomingEventsHtml(list) {
  const now = new Date().toISOString();
  const next = list.filter((a) => a.event_start && (a.event_end || a.event_start) >= now)
    .sort((x, y) => x.event_start.localeCompare(y.event_start)).slice(0, 4);
  if (!next.length) return "";
  return `<div class="white-card events"><h3>Program akan datang</h3><ul class="detail-list">
    ${next.map((a) => `<li><span>${fmtDateTime(a.event_start)}${a.venue ? " · " + esc(a.venue) : ""}</span><b><a href="#pengumuman/${esc(a.id)}">${esc(a.title)}</a></b></li>`).join("")}
  </ul></div>`;
}

export async function viewPengumuman(main, params, alive) {
  const id = params[0];
  const list = await loadAnnouncements();
  if (!alive()) return;

  if (id) {
    const a = list.find((x) => x.id === id);
    if (!a) {
      main.innerHTML = `${pageHeading("PENGUMUMAN", "Pengumuman tidak dijumpai")}<p>Pengumuman ini mungkin telah diarkibkan.</p>
        <button class="secondary" data-go="pengumuman">Kembali ke senarai</button>`;
      return;
    }
    const img = a.image_path ? publicUrl("awam", a.image_path) : "";
    const pdf = a.attachment_path ? publicUrl("awam", a.attachment_path) : "";
    main.innerHTML = `${pageHeading(LABELS.ann_category[a.category] || "PENGUMUMAN", a.title, a.summary || "")}
      <article class="white-card ann-detail">
        <p class="fine">Diterbitkan ${fmtDate(a.published_at)}</p>
        ${whenHtml(a)}
        ${img ? `<img class="ann-image" src="${esc(img)}" alt="">` : ""}
        <div class="ann-body">${esc(a.body || "").replace(/\n/g, "<br>")}</div>
        <div class="actions" style="margin-top:18px">
          ${pdf ? `<a class="secondary button" href="${esc(pdf)}" target="_blank" rel="noopener">Muat turun lampiran (PDF)</a>` : ""}
          <a class="primary button" href="${esc(shareLink(a))}" target="_blank" rel="noopener">Kongsi di WhatsApp</a>
          <button class="text-button" data-go="pengumuman">← Semua pengumuman</button>
        </div>
      </article>`;
    return;
  }

  const cats = [["", "Semua"], ...Object.entries(LABELS.ann_category)];
  const render = (cat) => {
    const shown = list.filter((a) => !cat || a.category === cat)
      .sort((x, y) => (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0));
    main.querySelector("#ann-list").innerHTML =
      shown.map(cardHtml).join("") || '<p class="fine">Tiada pengumuman dalam kategori ini.</p>';
    main.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("on", b.dataset.cat === cat));
  };
  main.innerHTML = `${pageHeading("PENGUMUMAN", "Pengumuman & program", "Makluman rasmi PIBG: mesyuarat, program sekolah, gambaran bajet dan kempen sumbangan.")}
    <div class="tabs" role="tablist">${cats.map(([k, v]) => `<button type="button" role="tab" class="tab-btn" data-cat="${k}">${esc(v)}</button>`).join("")}</div>
    ${upcomingEventsHtml(list)}
    <div class="ann-grid" id="ann-list"></div>`;
  main.querySelector(".tabs").onclick = (e) => {
    const b = e.target.closest("[data-cat]");
    if (b) render(b.dataset.cat);
  };
  render("");
}

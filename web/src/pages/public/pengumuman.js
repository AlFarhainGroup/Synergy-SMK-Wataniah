// PRD ANN-03 / ANN-04: public announcements, events and tentative programme.
import { esc, fmtDate, fmtDateTime } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { DEMO, publicUrl, sb, unwrap } from "../../lib/supabase.js";
import { tag } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";

export const loadAnnouncements = () =>
  unwrap(sb.from("public_announcements").select("*").order("published_at", { ascending: false }).limit(100));

// ANN-03: on the live site, share /api/share?id=… so WhatsApp shows this announcement's own
// title and picture (see web/api/share.js); it forwards to #pengumuman/<id>.
const shareLink = (a) => {
  const url = DEMO
    ? location.origin + location.pathname + "#pengumuman/" + a.id
    : location.origin + "/api/share?id=" + encodeURIComponent(a.id);
  return "https://wa.me/?text=" + encodeURIComponent(`${a.title}\n${url}`);
};

// ANN-06: an .ics file that opens in Google Calendar, iPhone and Outlook. Times are in UTC.
const icsTime = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (t) => String(t || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
const icsFold = (line) => line.match(/.{1,73}/g).join("\r\n ");
export function icsFor(a) {
  const end = a.event_end || new Date(new Date(a.event_start).getTime() + 2 * 3600e3).toISOString();
  const url = location.origin + location.pathname + "#pengumuman/" + a.id;
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SINERGY PIBG SMKA Wataniah//MS", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${a.id}@sinergy-pibg`, `DTSTAMP:${icsTime(new Date().toISOString())}`,
    `DTSTART:${icsTime(a.event_start)}`, `DTEND:${icsTime(end)}`,
    `SUMMARY:${icsText(a.title)}`,
    a.venue ? `LOCATION:${icsText(a.venue)}` : "",
    `DESCRIPTION:${icsText((a.summary ? a.summary + "\n" : "") + url)}`, `URL:${url}`,
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean).map(icsFold).join("\r\n") + "\r\n";
}

function downloadIcs(a) {
  const blob = new Blob([icsFor(a)], { type: "text/calendar;charset=utf-8" });
  const link = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(blob),
    download: (a.title.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 50) || "program") + ".ics",
  });
  document.body.append(link);
  link.click();
  setTimeout(() => (URL.revokeObjectURL(link.href), link.remove()), 1000);
}

const whenHtml = (a) =>
  a.event_start
    ? `<p class="ann-when">📅 ${fmtDateTime(a.event_start)}${a.event_end ? " – " + fmtDateTime(a.event_end) : ""}${a.venue ? " · " + esc(a.venue) : ""}</p>`
    : "";

function cardHtml(a) {
  return `<article class="white-card ann-card${a.pinned ? " pinned" : ""}">
    <div class="ann-meta">${tag(LABELS.ann_category[a.category] || a.category, a.category === "mesyuarat" ? "info" : "")}
      ${a.pinned ? tag("Penting", "warn") : ""}<small>${fmtDate(a.published_at)}</small></div>
    ${a.category === "poster" && a.image_path ? `<a href="#pengumuman/${esc(a.id)}" class="ann-thumb"><img src="${esc(publicUrl("awam", a.image_path))}" alt="Poster: ${esc(a.title)}" loading="lazy"></a>` : ""}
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
        ${img ? `<a href="${esc(img)}" target="_blank" rel="noopener" title="Buka gambar saiz penuh"><img class="ann-image${a.category === "poster" ? " poster" : ""}" src="${esc(img)}" alt="${a.category === "poster" ? "Poster: " + esc(a.title) : ""}"></a>` : ""}
        <div class="ann-body">${esc(a.body || "").replace(/\n/g, "<br>")}</div>
        <div class="actions" style="margin-top:18px">
          ${pdf ? `<a class="secondary button" href="${esc(pdf)}" target="_blank" rel="noopener">Muat turun lampiran (PDF)</a>` : ""}
          <a class="primary button" href="${esc(shareLink(a))}" target="_blank" rel="noopener">Kongsi di WhatsApp</a>
          ${a.event_start ? '<button type="button" class="secondary" id="ann-ics">📅 Tambah ke kalendar</button>' : ""}
          <button class="text-button" data-go="pengumuman">← Semua pengumuman</button>
        </div>
      </article>`;
    const ics = main.querySelector("#ann-ics");
    if (ics) ics.onclick = () => downloadIcs(a);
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

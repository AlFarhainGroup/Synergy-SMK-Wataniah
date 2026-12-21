// Side menu: one item per section, as in PRD v1 (dashboard, announcements, school project &
// tender, aduan). The pages of the current section appear as tabs above the page (#subnav).
import { esc } from "./lib/format.js";
import { qs, qsa } from "./lib/ui.js";
import { ADMIN_MENU } from "./session.js";
import { hasRole } from "./state.js";

// [section label, icon, [[route, tab label], ...]]
export const PUBLIC_NAV = [
  ["Papan pemuka", "◫", [["ringkasan", "Ringkasan dana"], ["ketelusan", "Rekod & ketelusan"], ["pengesahan", "Semakan data"]]],
  ["Pengumuman", "✎", [["pengumuman", "Berita & program"], ["mat", "Persediaan MAT 2027"]]],
  ["Projek & tender", "▤", [["projek", "Projek sekolah"], ["tandas", "Projek tandas"], ["tender", "Sebut harga & tender"], ["roadmap", "SMKAW 2030"], ["sumbang", "Sumbang & bayaran"]]],
  ["Aduan", "◬", [["aduan", "Hantar aduan"], ["statistik-aduan", "Papan aduan"], ["semak", "Semak status"]]],
  ["Kedai PIBG", "▧", [["kedai", "Kedai PIBG"]]],
];

// Admin sections, keyed by the group in ADMIN_MENU.
const ADMIN_SECTIONS = {
  dashboard: ["Papan pemuka", "◫"],
  announcements: ["Pengumuman", "✎"],
  projects: ["Projek & tender", "▤"],
  aduan: ["Aduan", "◬"],
  shop: ["Kedai PIBG", "▧"],
  system: ["Sistem & akaun", "⚙"],
};

/** Admin sections with only the pages this user's roles allow: [label, icon, [[view, label]...]] */
function adminNav() {
  const out = [];
  for (const [key, [label, icon]] of Object.entries(ADMIN_SECTIONS)) {
    const pages = ADMIN_MENU.filter(([, , , roles, g]) => g === key && (!roles.length || hasRole(...roles))).map(
      ([r, t]) => ["admin" + (r ? "/" + r : ""), t],
    );
    pages.length && out.push([label, icon, pages]);
  }
  return out;
}

const sideLink = ([label, icon, pages]) =>
  `<a href="#${pages[0][0]}" data-views="${pages.map((p) => p[0]).join(" ")}">${icon} <span>${esc(label)}</span></a>`;

export function renderPublicNav() {
  qs("#nav-public").innerHTML = PUBLIC_NAV.map(sideLink).join("");
}

export function renderAdminNav() {
  qs("#nav-admin-links").innerHTML = adminNav().map(sideLink).join("");
}

/** Mark the current section in the side menu and show its pages as tabs. `view` is e.g. "projek" or "admin/transaksi". */
export function markNav(view) {
  qsa(".sidebar [data-views]").forEach((a) => {
    const on = a.dataset.views.split(" ").includes(view);
    a.classList.toggle("active", on);
    on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    // Phones: the menu is one horizontal strip; bring the current section into view.
    const strip = on && a.closest("nav");
    strip && strip.scrollWidth > strip.clientWidth &&
      (strip.scrollLeft += a.getBoundingClientRect().left - strip.getBoundingClientRect().left - 16);
  });
  const sections = view.startsWith("admin") ? adminNav() : PUBLIC_NAV;
  const section = sections.find(([, , pages]) => pages.some((p) => p[0] === view));
  const sub = qs("#subnav");
  if (!section || section[2].length < 2) {
    sub.hidden = true;
    sub.innerHTML = "";
    return;
  }
  sub.setAttribute("aria-label", section[0]);
  sub.innerHTML = section[2]
    .map(([v, t]) => `<a href="#${v}" ${v === view ? 'class="on" aria-current="page"' : ""}>${esc(t)}</a>`)
    .join("");
  sub.hidden = false;
  const cur = sub.querySelector(".on");
  sub.scrollWidth > sub.clientWidth && cur && (sub.scrollLeft = cur.offsetLeft - 20);
}

// Phones (≤700px): the side menu becomes a drawer opened by "☰ Menu" in the top bar.
const PHONE = "(max-width: 700px)";
export function initMobileNav() {
  const sidebar = qs(".sidebar");
  sidebar.id ||= "sidebar";
  const btn = Object.assign(document.createElement("button"), {
    type: "button",
    className: "menu-toggle",
    innerHTML: '<span aria-hidden="true">☰</span> Menu',
  });
  btn.setAttribute("aria-controls", sidebar.id);
  btn.setAttribute("aria-expanded", "false");
  qs(".topbar").prepend(btn);
  const backdrop = Object.assign(document.createElement("div"), { className: "nav-backdrop" });
  document.body.append(backdrop);

  const setOpen = (open) => {
    document.body.classList.toggle("nav-open", open);
    btn.setAttribute("aria-expanded", String(open));
    // Focus once the drawer is visible (it is hidden until the class applies).
    open && setTimeout(() => (sidebar.querySelector("a.active") || sidebar.querySelector("nav a[href]"))?.focus({ preventScroll: true }), 60);
  };
  const close = () => document.body.classList.contains("nav-open") && (setOpen(false), btn.focus({ preventScroll: true }));
  btn.onclick = () => setOpen(!document.body.classList.contains("nav-open"));
  backdrop.onclick = close;
  sidebar.addEventListener("click", (e) => e.target.closest("a[href]") && setOpen(false));
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
  window.addEventListener("hashchange", () => setOpen(false));
  // Leaving the phone layout (rotate, resize) must not leave the page locked.
  matchMedia(PHONE).addEventListener("change", (m) => !m.matches && setOpen(false));
}

import "./styles.css";
import { clearCachedData, initPwa } from "./pwa/register.js";
import { viewPengumuman } from "./pages/public/pengumuman.js";
import { viewTender } from "./pages/public/tender.js";
import { viewStatistik } from "./pages/public/statistik.js";
import { adminAnnouncements } from "./pages/admin/pengumuman.js";
import { adminTenders } from "./pages/admin/tender.js";
import { esc } from "./lib/format.js";
import { AUTH_LINK, sb } from "./lib/supabase.js";
import { viewSetPassword } from "./pages/public/katalaluan.js";
import { closeDialog, qs, qsa } from "./lib/ui.js";
import { adminComplaints } from "./pages/admin/aduan.js";
import { adminAccount } from "./pages/admin/akaun.js";
import { adminAudit } from "./pages/admin/audit.js";
import { adminDashboard } from "./pages/admin/dashboard.js";
import { adminDocuments } from "./pages/admin/dokumen.js";
import { adminShop } from "./pages/admin/kedai.js";
import { adminUsers } from "./pages/admin/pengguna.js";
import { adminProjects } from "./pages/admin/projek.js";
import { adminDonations } from "./pages/admin/sumbangan.js";
import { adminSettings } from "./pages/admin/tetapan.js";
import { adminTransactions } from "./pages/admin/transaksi.js";
import { adminTasks } from "./pages/admin/tugasan.js";
import { viewAduan } from "./pages/public/aduan.js";
import { viewKedai } from "./pages/public/kedai.js";
import { viewKetelusan } from "./pages/public/ketelusan.js";
import { viewLogin } from "./pages/public/login.js";
import { viewMat, viewPengesahan } from "./pages/public/mat.js";
import { viewProjek, viewTandas } from "./pages/public/projek.js";
import { viewRingkasan } from "./pages/public/ringkasan.js";
import { viewRoadmap } from "./pages/public/roadmap.js";
import { viewSemak } from "./pages/public/semak.js";
import { viewSumbang } from "./pages/public/sumbang.js";
import { viewDuaLangkah } from "./pages/public/dualangkah.js";
import { mfaPending } from "./lib/mfa.js";
import {
  ADMIN_MENU,
  loadProfile,
  loadSettings,
  renderChrome,
} from "./session.js";
import { hasRole, state } from "./state.js";

const PUBLIC_ROUTES = {
  ringkasan: viewRingkasan,
  tandas: viewTandas,
  projek: viewProjek,
  mat: viewMat,
  ketelusan: viewKetelusan,
  roadmap: viewRoadmap,
  sumbang: viewSumbang,
  kedai: viewKedai,
  aduan: viewAduan,
  semak: viewSemak,
  pengesahan: viewPengesahan,
  "log-masuk": viewLogin,
  "kata-laluan": viewSetPassword,
  "dua-langkah": viewDuaLangkah,
  pengumuman: viewPengumuman,
  tender: viewTender,
  "statistik-aduan": viewStatistik,
};

const ADMIN_ROUTES = {
  "": adminDashboard,
  transaksi: adminTransactions,
  sumbangan: adminDonations,
  projek: adminProjects,
  dokumen: adminDocuments,
  tugasan: adminTasks,
  aduan: adminComplaints,
  kedai: adminShop,
  tetapan: adminSettings,
  pengguna: adminUsers,
  audit: adminAudit,
  akaun: adminAccount,
  pengumuman: adminAnnouncements,
  tender: adminTenders,
};

let navSeq = 0;

async function route() {
  const a = ++navSeq;
  closeDialog();
  let n = decodeURIComponent(location.hash.slice(1));
  if (
    ((!n || /access_token|error_description/.test(n)) && (n = "ringkasan"),
    n === "log-keluar")
  ) {
    (await sb.auth.signOut(),
      clearCachedData(),
      (state.profile = null),
      (state.session = null),
      renderChrome(),
      location.replace("#ringkasan"));
    return;
  }
  const t = n.split("/"),
    e = qs("#main");
  let i, o, l;
  if (t[0] === "admin") {
    if (!state.session) {
      location.replace("#log-masuk");
      return;
    }
    if (mfaPending()) {
      location.replace("#dua-langkah");
      return;
    }
    if (!state.profile) {
      location.replace("#log-masuk");
      return;
    }
    const d = t[1] || "",
      u = ADMIN_MENU.find(([c]) => c === d);
    if (!u || !ADMIN_ROUTES[d]) {
      location.replace("#admin");
      return;
    }
    if (u[3].length && !hasRole(...u[3])) {
      e.innerHTML =
        '<div class="note bad"><strong>Tiada kebenaran</strong><p>Peranan anda tidak membenarkan akses ke bahagian ini.</p></div>';
      return;
    }
    ((i = ADMIN_ROUTES[d]),
      (o = t.slice(2)),
      (l = "admin" + (d ? "/" + d : "")));
  } else {
    if (((i = PUBLIC_ROUTES[t[0]]), !i)) {
      location.replace("#ringkasan");
      return;
    }
    ((o = t.slice(1)), (l = t[0]));
  }
  (qsa("[data-view]").forEach((d) => {
    const u = d.dataset.view === l;
    // Phones: the menu is one horizontal strip; bring the current page into view.
    const strip = u && d.closest("nav");
    strip && strip.scrollWidth > strip.clientWidth &&
      (strip.scrollLeft += d.getBoundingClientRect().left - strip.getBoundingClientRect().left - 16);
    (d.classList.toggle("active", u),
      u
        ? d.setAttribute("aria-current", "page")
        : d.removeAttribute("aria-current"));
  }),
    (e.onclick = null),
    (e.innerHTML = '<p class="loading">Memuatkan…</p>'));
  try {
    await i(e, o, () => a === navSeq);
  } catch (d) {
    if (a !== navSeq) return;
    ((e.innerHTML = `<div class="note bad"><strong>Maklumat tidak dapat dimuatkan</strong><p>${esc(d.message || d)}</p><button class="secondary" id="retry">Cuba semula</button></div>`),
      (e.querySelector("#retry").onclick = () => location.reload()));
  }
  a === navSeq &&
    (window.scrollTo(0, 0),
    e.focus({
      preventScroll: !0,
    }));
}

async function init() {
  const { data: a } = await sb.auth.getSession();
  // Invite and password-reset links: ask for a password first. Expired links: say so.
  if (AUTH_LINK.error) {
    state.authLinkError = AUTH_LINK.error === "otp_expired"
      ? "Pautan e-mel ini tidak sah atau telah tamat tempoh. Pautan hanya boleh digunakan sekali. Minta superadmin menghantar jemputan baharu, atau gunakan \"Lupa kata laluan\"."
      : AUTH_LINK.message || "Pautan e-mel tidak dapat digunakan.";
    history.replaceState(null, "", location.pathname + location.search + "#log-masuk");
  } else if (a.session && ["invite", "recovery", "signup", "magiclink"].includes(AUTH_LINK.type)) {
    state.recovery = !0;
    history.replaceState(null, "", location.pathname + location.search + "#kata-laluan");
  }
  ((state.session = a.session),
    await Promise.all([loadProfile(), loadSettings().catch(() => {})]),
    renderChrome(),
    sb.auth.onAuthStateChange((n, t) => {
      setTimeout(async () => {
        var i, o, l;
        const e =
          (o = (i = state.session) == null ? void 0 : i.user) == null
            ? void 0
            : o.id;
        ((state.session = t),
          n === "PASSWORD_RECOVERY" && (state.recovery = !0),
          (n === "SIGNED_OUT" ||
            ((l = t == null ? void 0 : t.user) == null ? void 0 : l.id) !== e ||
            n === "USER_UPDATED") &&
            (await loadProfile(), renderChrome()),
          n === "PASSWORD_RECOVERY" && (location.hash = "kata-laluan"));
      }, 0);
    }),
    window.addEventListener("hashchange", route),
    document.addEventListener("click", (n) => {
      const t = n.target.closest("[data-go]");
      if (t) {
        n.preventDefault();
        const e = t.dataset.go;
        location.hash.slice(1) === e ? route() : (location.hash = e);
      }
    }),
    document.getElementById("dlg").addEventListener("click", (n) => {
      const t = n.currentTarget;
      if (n.target.closest(".close")) t.close();
      else if (n.target === t) {
        const e = t.getBoundingClientRect();
        (n.clientX < e.left ||
          n.clientX > e.right ||
          n.clientY < e.top ||
          n.clientY > e.bottom) &&
          t.close();
      }
    }),
    (state.ready = !0),
    await route());
}

initPwa();
init();

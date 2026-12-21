import { esc } from "./lib/format.js";
import { sb, unwrap } from "./lib/supabase.js";
import { qs } from "./lib/ui.js";
import { hasRole, state } from "./state.js";
import { loadMfa } from "./lib/mfa.js";

// [route, label, icon, roles (empty = everyone), group]. Groups follow PRD v1:
// admin dashboard (financial summary), announcements, school project & tender, aduan.
const ADMIN_MENU = [
  ["", "Papan pemuka", "◫", [], "PAPAN PEMUKA & KEWANGAN"],
  ["transaksi", "Transaksi & kelulusan", "◎", ["ydp", "bendahari", "pic"], "PAPAN PEMUKA & KEWANGAN"],
  ["sumbangan", "Notis sumbangan", "◈", ["ydp", "bendahari"], "PAPAN PEMUKA & KEWANGAN"],
  ["dokumen", "Dokumen & bukti", "▣", ["ydp", "bendahari", "setiausaha", "pic"], "PAPAN PEMUKA & KEWANGAN"],
  ["pengumuman", "Berita & program", "✎", ["ydp", "setiausaha"], "PENGUMUMAN"],
  ["projek", "Projek & fasa", "▤", ["ydp", "setiausaha", "bendahari", "pic"], "PROJEK SEKOLAH & TENDER"],
  ["tender", "Sebut harga & tender", "⚖", ["ydp", "bendahari", "setiausaha", "pic", "pengetua"], "PROJEK SEKOLAH & TENDER"],
  ["tugasan", "Tugasan & MAT", "▦", ["ydp", "setiausaha", "pic"], "PROJEK SEKOLAH & TENDER"],
  ["aduan", "Aduan & laporan", "◬", ["aduan_penyaring", "ydp", "pengetua"], "ADUAN"],
  ["kedai", "Kedai PIBG", "▧", ["kedai", "bendahari"], "LAIN-LAIN"],
  ["tetapan", "Tetapan laman", "⚙", ["superadmin", "ydp", "setiausaha", "bendahari", "kedai"], "LAIN-LAIN"],
  ["pengguna", "Pengguna & peranan", "☷", ["superadmin"], "LAIN-LAIN"],
  ["audit", "Log audit", "☰", ["ydp", "bendahari", "superadmin"], "LAIN-LAIN"],
  ["akaun", "Akaun saya", "◌", [], "LAIN-LAIN"],
];

async function loadSettings() {
  const a = await unwrap(sb.from("settings").select("key,value"));
  state.settings = Object.fromEntries(a.map((t) => [t.key, t.value || {}]));
  const n = state.settings.umum || {};
  (n.hala_tuju && (qs("#side-vision").textContent = n.hala_tuju),
    (qs("#side-tag").textContent = n.mesyuarat_seterusnya || ""),
    n.banner_tajuk && (qs("#banner-title").textContent = n.banner_tajuk),
    n.banner_teks && (qs("#banner-text").textContent = n.banner_teks));
}

async function loadProfile() {
  if (!state.session) {
    state.profile = null;
    state.mfa = null;
    return;
  }
  await loadMfa();
  const { data: a } = await sb.rpc("my_profile");
  state.profile = a || null;
}

function renderChrome() {
  const a = !!state.profile;
  ((qs("#nav-admin").hidden = !a),
    (qs("#mode-tag").textContent = a
      ? `Pentadbir · ${state.profile.full_name}`
      : "Paparan ibu bapa"),
    (qs("#side-login").textContent = state.session
      ? "Log keluar"
      : "Log masuk pentadbir"),
    (qs("#side-login").href = state.session ? "#log-keluar" : "#log-masuk"),
    a &&
      (qs("#nav-admin-links").innerHTML = ADMIN_MENU.filter(
        ([, , , n]) => !n.length || hasRole(...n),
      )
        .map(
          ([n, t, e, , g], i, list) =>
            (g !== list[i - 1]?.[4] ? `<p class="nav-head">${esc(g)}</p>` : "") +
            `<a href="#admin${n ? "/" + n : ""}" data-view="admin${n ? "/" + n : ""}">${e} <span>${esc(t)}</span></a>`,
        )
        .join("")));
}

async function refreshSession() {
  const { data: a } = await sb.auth.getSession();
  ((state.session = a.session), await loadProfile(), renderChrome());
}


export { ADMIN_MENU, loadSettings, loadProfile, renderChrome, refreshSession };

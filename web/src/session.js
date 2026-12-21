import { esc } from "./lib/format.js";
import { sb, unwrap } from "./lib/supabase.js";
import { qs } from "./lib/ui.js";
import { hasRole, state } from "./state.js";
import { loadMfa } from "./lib/mfa.js";
import { renderAdminNav } from "./nav.js";

// [route, tab label, icon, roles (empty = everyone), section]. Sections (see src/nav.js)
// follow PRD v1: dashboard & finance, announcements, school project & tender, aduan.
const ADMIN_MENU = [
  ["", "Ringkasan", "◫", [], "dashboard"],
  ["transaksi", "Transaksi & kelulusan", "◎", ["ydp", "bendahari", "pic"], "dashboard"],
  ["sumbangan", "Notis sumbangan", "◈", ["ydp", "bendahari"], "dashboard"],
  ["dokumen", "Dokumen & bukti", "▣", ["ydp", "bendahari", "setiausaha", "pic"], "dashboard"],
  ["pengumuman", "Berita & program", "✎", ["ydp", "setiausaha"], "announcements"],
  ["projek", "Projek & fasa", "▤", ["ydp", "setiausaha", "bendahari", "pic"], "projects"],
  ["tender", "Sebut harga & tender", "⚖", ["ydp", "bendahari", "setiausaha", "pic", "pengetua"], "projects"],
  ["tugasan", "Tugasan & MAT", "▦", ["ydp", "setiausaha", "pic"], "projects"],
  ["aduan", "Aduan & laporan", "◬", ["aduan_penyaring", "ydp", "pengetua"], "aduan"],
  ["kedai", "Kedai PIBG", "▧", ["kedai", "bendahari"], "shop"],
  ["tetapan", "Tetapan laman", "⚙", ["superadmin", "ydp", "setiausaha", "bendahari", "kedai"], "system"],
  ["pengguna", "Pengguna & peranan", "☷", ["superadmin"], "system"],
  ["audit", "Log audit", "☰", ["ydp", "bendahari", "superadmin"], "system"],
  ["akaun", "Akaun saya", "◌", [], "system"],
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
    a && renderAdminNav());
}

async function refreshSession() {
  const { data: a } = await sb.auth.getSession();
  ((state.session = a.session), await loadProfile(), renderChrome());
}


export { ADMIN_MENU, loadSettings, loadProfile, renderChrome, refreshSession };

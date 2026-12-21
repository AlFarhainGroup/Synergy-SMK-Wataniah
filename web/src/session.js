import { esc } from "./lib/format.js";
import { sb, unwrap } from "./lib/supabase.js";
import { qs } from "./lib/ui.js";
import { hasRole, state } from "./state.js";
import { loadMfa } from "./lib/mfa.js";

const ADMIN_MENU = [
  ["", "Papan kerja", "◫", []],
  ["transaksi", "Transaksi & kelulusan", "◎", ["ydp", "bendahari", "pic"]],
  ["sumbangan", "Notis sumbangan", "◈", ["ydp", "bendahari"]],
  ["projek", "Projek & fasa", "▤", ["ydp", "setiausaha", "bendahari", "pic"]],
  [
    "dokumen",
    "Dokumen & bukti",
    "▣",
    ["ydp", "bendahari", "setiausaha", "pic"],
  ],
  ["tugasan", "Tugasan & MAT", "▦", ["ydp", "setiausaha", "pic"]],
  ["pengumuman", "Pengumuman & program", "✎", ["ydp", "setiausaha"]],
  ["tender", "Sebut harga & tender", "⚖", ["ydp", "bendahari", "setiausaha", "pic", "pengetua"]],
  ["aduan", "Aduan sulit", "◬", ["aduan_penyaring", "ydp", "pengetua"]],
  ["kedai", "Kedai PIBG", "▧", ["kedai", "bendahari"]],
  [
    "tetapan",
    "Tetapan laman",
    "⚙",
    ["superadmin", "ydp", "setiausaha", "bendahari", "kedai"],
  ],
  ["pengguna", "Pengguna & peranan", "☷", ["superadmin"]],
  ["audit", "Log audit", "☰", ["ydp", "bendahari", "superadmin"]],
  ["akaun", "Akaun saya", "◌", []],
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
          ([n, t, e]) =>
            `<a href="#admin${n ? "/" + n : ""}" data-view="admin${n ? "/" + n : ""}">${e} <span>${esc(t)}</span></a>`,
        )
        .join("")));
}

async function refreshSession() {
  const { data: a } = await sb.auth.getSession();
  ((state.session = a.session), await loadProfile(), renderChrome());
}


export { ADMIN_MENU, loadSettings, loadProfile, renderChrome, refreshSession };

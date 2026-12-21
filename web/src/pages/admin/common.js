import { esc } from "../../lib/format.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { toast } from "../../lib/ui.js";
import { state } from "../../state.js";

const myUserId = () => {
  var a, n;
  return (n = (a = state.session) == null ? void 0 : a.user) == null
    ? void 0
    : n.id;
};

const APPROVER_ROLES = ["ydp", "bendahari"];

let namesCache = null;

function setNamesCache(value) {
  namesCache = value;
}

async function adminNames() {
  if (!namesCache) {
    const a = await unwrap(sb.from("admin_users").select("user_id,full_name"));
    namesCache = Object.fromEntries(a.map((n) => [n.user_id, n.full_name]));
  }
  return namesCache;
}

const loadProjects = () =>
  unwrap(sb.from("projects").select("id,slug,name,is_fund,sort").order("sort"));

const loadPhases = () =>
  unwrap(
    sb
      .from("project_phases")
      .select("id,project_id,phase_no,name")
      .order("phase_no"),
  );

async function countOf(a) {
  const { count: n, error: t } = await a;
  return t ? null : (n ?? 0);
}

function adminHeading(a, n, t = "") {
  return `<div class="heading"><div><span class="eyebrow">PANEL PENTADBIR</span><h1>${esc(a)}</h1>${n ? `<p>${esc(n)}</p>` : ""}</div>${t}</div>`;
}

function tabsHtml(a, n, t) {
  return `<div class="tabs" role="tablist">${a.map(([e, i]) => `<a role="tab" href="#${t}${e ? "/" + e : ""}" class="${e === n ? "on" : ""}" aria-selected="${e === n}">${esc(i)}</a>`).join("")}</div>`;
}

async function run(a, n, t) {
  a && (a.disabled = !0);
  try {
    const e = await n();
    return (t && toast(t), e ?? !0);
  } catch (e) {
    return (toast(e.message || String(e), "err"), !1);
  } finally {
    a && (a.disabled = !1);
  }
}

const refresh = () => window.dispatchEvent(new HashChangeEvent("hashchange"));

export {
  myUserId,
  APPROVER_ROLES,
  namesCache,
  setNamesCache,
  adminNames,
  loadProjects,
  loadPhases,
  countOf,
  adminHeading,
  tabsHtml,
  run,
  refresh,
};

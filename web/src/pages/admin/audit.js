import { esc, fmtDateTime } from "../../lib/format.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { openDialog } from "../../lib/ui.js";
import { adminHeading, adminNames } from "./common.js";

async function adminAudit(a, n, t) {
  const e = n[0] || "";
  let i = sb
    .from("audit_log")
    .select("*")
    .order("at", {
      ascending: !1,
    })
    .limit(200);
  e && (i = i.eq("table_name", e));
  const [o, l] = await Promise.all([unwrap(i), adminNames()]);
  if (!t()) return;
  const d = [
      "transactions",
      "projects",
      "project_phases",
      "documents",
      "settings",
      "tasks",
      "admin_users",
      "products",
      "orders",
      "donation_notices",
      "complaints",
      "announcements",
      "tenders",
    ],
    u = (r) =>
      r.action !== "UPDATE"
        ? ""
        : Object.keys(r.new_data || {})
            .filter((k) => {
              var b;
              return (
                JSON.stringify(r.new_data[k]) !==
                  JSON.stringify((b = r.old_data) == null ? void 0 : b[k]) &&
                k !== "updated_at"
              );
            })
            .join(", ");
  ((a.innerHTML = `${adminHeading("Log audit", "200 perubahan terkini. Log ini tidak boleh diubah atau dipadam dari aplikasi.")}
  <select id="a-filter" aria-label="Tapis jadual" style="max-width:320px;margin-bottom:14px"><option value="">Semua jadual</option>${d.map((r) => `<option ${r === e ? "selected" : ""}>${r}</option>`).join("")}</select>
  <div class="table-scroll white-card"><table><thead><tr><th>Masa</th><th>Oleh</th><th>Jadual</th><th>Tindakan</th><th>Medan berubah</th><th></th></tr></thead><tbody>
  ${
    o
      .map(
        (
          r,
        ) => `<tr><td>${fmtDateTime(r.at)}</td><td>${esc(l[r.actor] || (r.actor ? "Pengguna lain" : "Sistem"))}</td><td>${esc(r.table_name)}</td><td>${esc(r.action)}</td><td><small>${esc(u(r))}</small></td>
  <td><button class="mini" data-id="${r.id}">Lihat</button></td></tr>`,
      )
      .join("") || '<tr><td colspan="6">Tiada log.</td></tr>'
  }</tbody></table></div>`),
    (a.querySelector("#a-filter").onchange = (r) => {
      location.hash =
        "admin/audit" + (r.target.value ? "/" + r.target.value : "");
    }));
  const c = Object.fromEntries(o.map((r) => [String(r.id), r]));
  a.querySelector("tbody").onclick = (r) => {
    const k = r.target.closest("[data-id]");
    if (!k) return;
    const b = c[k.dataset.id];
    openDialog(
      "LOG AUDIT",
      `<h2>${esc(b.table_name)} · ${esc(b.action)}</h2><p class="muted">${fmtDateTime(b.at)} · ${esc(l[b.actor] || "")}</p>
    <div class="json-grid"><div><h3>Sebelum</h3><pre>${esc(JSON.stringify(b.old_data, null, 2))}</pre></div><div><h3>Selepas</h3><pre>${esc(JSON.stringify(b.new_data, null, 2))}</pre></div></div>`,
    );
  };
}

export { adminAudit };

import { esc } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { closeDialog, formData, openDialog, tag, toast } from "../../lib/ui.js";
import { adminHeading, refresh, run, setNamesCache } from "./common.js";

async function adminUsers(a, n, t) {
  const [e, w] = await Promise.all([
    unwrap(sb.from("admin_users").select("*").order("full_name")),
    unwrap(sb.rpc("admin_alert_optins")).catch(() => []),
  ]);
  const wa = Object.fromEntries((w || []).map((x) => [x.user_id, x]));
  if (!t()) return;
  setNamesCache(null);
  const i = (l = []) =>
    Object.entries(LABELS.roles)
      .map(
        ([d, u]) =>
          `<label class="check"><input type="checkbox" data-multi="1" name="roles" value="${d}" ${l.includes(d) ? "checked" : ""}> ${esc(u)}</label>`,
      )
      .join("");
  ((a.innerHTML = `${adminHeading("Pengguna & peranan", "Hanya superadmin. Cipta akaun dahulu di Supabase › Authentication › Users, kemudian beri peranan di sini.")}
  <div class="toilet-grid"><article class="white-card"><h2>Beri akses pentadbir</h2><form id="u-form">
    <label for="u-email">E-mel akaun</label><input id="u-email" name="email" type="email" required>
    <label for="u-name">Nama penuh</label><input id="u-name" name="full_name" required minlength="2" maxlength="120">
    <fieldset class="roles"><legend>Peranan</legend>${i()}</fieldset>
    <button class="primary" type="submit">Simpan akses</button></form></article>
  <article class="white-card"><h2>Panduan peranan</h2><ul class="impact-list">
    <li><b>YDP & Bendahari</b>: pelulus kewangan. Lantik sekurang-kurangnya dua orang supaya semakan berganda boleh berjalan.</li>
    <li><b>Penyaring aduan</b>: menyaring dan mengurus aduan. <b>Lihat identiti pengadu</b> diberi kepada seorang dua sahaja.</li>
    <li><b>Superadmin</b>: urusan teknikal sahaja; tidak memberi kuasa meluluskan kewangan.</li>
    <li>Nyahaktifkan akaun AJK yang tamat tempoh selepas MAT.</li></ul></article></div>
  <div class="table-scroll white-card" style="margin-top:18px"><table><thead><tr><th>Nama</th><th>E-mel</th><th>Peranan</th><th>Status</th><th title="Makluman aduan melalui WhatsApp (ditetapkan sendiri oleh pengguna di Akaun saya)">WhatsApp</th><th></th></tr></thead><tbody>
  ${e
    .map(
      (
        l,
      ) => `<tr><td>${esc(l.full_name)}</td><td>${esc(l.email || "")}</td><td>${l.roles.map((d) => tag(LABELS.roles[d] || d)).join(" ")}</td><td>${l.active ? tag("Aktif", "ok") : tag("Tidak aktif", "bad")}</td><td>${wa[l.user_id]?.enabled ? tag("Makluman aktif", "ok") + ` <span class="fine">${esc(wa[l.user_id].phone_hint || "")}</span>` : '<span class="fine">—</span>'}</td>
  <td class="acts"><button class="mini" data-edit="${l.user_id}">Ubah</button></td></tr>`,
    )
    .join("")}</tbody></table></div>`),
    (a.querySelector("#u-form").onsubmit = async (l) => {
      l.preventDefault();
      const d = formData(l.target),
        u = [...l.target.querySelectorAll("input[name=roles]:checked")].map(
          (c) => c.value,
        );
      if (!u.length) {
        toast("Pilih sekurang-kurangnya satu peranan.", "err");
        return;
      }
      (await run(
        l.submitter,
        () =>
          unwrap(
            sb.rpc("grant_admin", {
              p_email: d.email,
              p_full_name: d.full_name,
              p_roles: u,
            }),
          ),
        "Akses disimpan.",
      )) && refresh();
    }));
  const o = Object.fromEntries(e.map((l) => [l.user_id, l]));
  a.querySelector("tbody").onclick = (l) => {
    const d = l.target.closest("[data-edit]");
    if (!d) return;
    const u = o[d.dataset.edit],
      c = openDialog(
        "UBAH PERANAN",
        `<h2>${esc(u.full_name)}</h2><form id="ue-form"><label for="ue-name">Nama</label><input id="ue-name" name="full_name" required value="${esc(u.full_name)}">
      <fieldset class="roles"><legend>Peranan</legend>${i(u.roles)}</fieldset>${'<label class="check"><input type="checkbox" name="active" ' + (u.active ? "checked" : "") + "> Akaun aktif</label>"}
      <button class="primary full" type="submit" style="margin-top:16px">Simpan</button></form>`,
      );
    c.querySelector("#ue-form").onsubmit = async (r) => {
      r.preventDefault();
      const k = formData(r.target),
        b = [...r.target.querySelectorAll("input[name=roles]:checked")].map(
          (m) => m.value,
        );
      (await run(
        r.submitter,
        () =>
          unwrap(
            sb
              .from("admin_users")
              .update({
                full_name: k.full_name,
                roles: b,
                active: k.active,
              })
              .eq("user_id", u.user_id),
          ),
        "Dikemas kini.",
      )) && (closeDialog(), refresh());
    };
  };
}

export { adminUsers };

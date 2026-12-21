import { esc, fmtDateTime, safeFileName } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, signedUrl, unwrap } from "../../lib/supabase.js";
import { askConfirm, formData, optionsHtml, tag, toast } from "../../lib/ui.js";
import {
  adminHeading,
  adminNames,
  loadPhases,
  loadProjects,
  myUserId,
  refresh,
  run,
} from "./common.js";
import { hasRole } from "../../state.js";

async function adminDocuments(a, n, t) {
  const [e, i, o, l] = await Promise.all([
    unwrap(
      sb
        .from("documents")
        .select("*")
        .order("created_at", {
          ascending: !1,
        })
        .limit(300),
    ),
    loadProjects(),
    loadPhases(),
    adminNames(),
  ]);
  if (!t()) return;
  const d = Object.fromEntries(i.map((m) => [m.id, m])),
    u = hasRole("ydp", "bendahari", "setiausaha");
  a.innerHTML = `${adminHeading("Dokumen & bukti", "Muat naik sebut harga, invois, resit, minit dan gambar. Dokumen sulit secara lalai; terbitkan selepas data peribadi dilindungi.")}
  <article class="white-card"><h2>Muat naik dokumen</h2><form id="d-form" class="form-grid doc-form">
    <div><label for="d-file">Fail (PDF, JPG, PNG, WebP · maks 10MB)</label><input id="d-file" name="file" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp"></div>
    <div><label for="d-title">Tajuk</label><input id="d-title" name="title" required maxlength="160"></div>
    <div><label for="d-type">Jenis</label><select id="d-type" name="doc_type">${optionsHtml(LABELS.doc_type, "invois")}</select></div>
    <div><label for="d-project">Projek</label><select id="d-project" name="project_id"><option value="">Umum</option>${i.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select></div>
    <div><label for="d-phase">Fasa</label><select id="d-phase" name="phase_id"><option value="">—</option></select></div>
    <div><label for="d-tx">No. rujukan transaksi (pilihan)</label><input id="d-tx" name="tx_ref" placeholder="TX-2026-000001"></div>
    <div><button class="primary" type="submit">Muat naik</button></div></form></article>
  <div class="table-scroll white-card" style="margin-top:18px"><table><thead><tr><th>Tajuk</th><th>Jenis</th><th>Projek</th><th>Dimuat naik</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>
  ${
    e.length
      ? e
          .map((m) => {
            var y;
            return `<tr><td>${esc(m.title)}</td><td>${esc(LABELS.doc_type[m.doc_type])}</td><td>${esc(((y = d[m.project_id]) == null ? void 0 : y.name) || "Umum")}</td>
    <td>${esc(l[m.uploaded_by] || "")}<br><small>${fmtDateTime(m.created_at)}</small></td><td>${m.is_public ? tag("Diterbitkan", "ok") : tag("Sulit")}</td>
    <td class="acts"><button class="mini" data-act="open" data-id="${m.id}">Buka</button>
    ${u && m.doc_type !== "penyata_bank" ? `<button class="mini" data-act="pub" data-id="${m.id}">${m.is_public ? "Tarik balik" : "Terbitkan"}</button>` : ""}
    ${(m.uploaded_by === myUserId() && !m.is_public) || hasRole("ydp", "bendahari") ? `<button class="mini danger" data-act="del" data-id="${m.id}">Padam</button>` : ""}</td></tr>`;
          })
          .join("")
      : '<tr><td colspan="6">Tiada dokumen.</td></tr>'
  }
  </tbody></table></div>`;
  const c = a.querySelector("#d-form"),
    r = a.querySelector("#d-project"),
    k = a.querySelector("#d-phase");
  ((r.onchange = () => {
    k.innerHTML =
      '<option value="">—</option>' +
      o
        .filter((m) => m.project_id === r.value)
        .map((m) => `<option value="${m.id}">Fasa ${m.phase_no}</option>`)
        .join("");
  }),
    (c.onsubmit = async (m) => {
      m.preventDefault();
      const y = formData(c),
        _ = c.querySelector("#d-file").files[0];
      if (!_) return;
      if (_.size > 10 * 1024 * 1024) {
        toast("Fail melebihi 10MB.", "err");
        return;
      }
      (await run(
        m.submitter,
        async () => {
          var ia;
          let v = null;
          if (y.tx_ref) {
            const sa = await unwrap(
              sb
                .from("transactions")
                .select("id")
                .eq("ref_no", y.tx_ref.toUpperCase())
                .maybeSingle(),
            );
            if (!sa) throw new Error("No. rujukan transaksi tidak dijumpai.");
            v = sa.id;
          }
          const B = `${((ia = d[y.project_id]) == null ? void 0 : ia.slug) || "umum"}/${crypto.randomUUID()}-${safeFileName(_.name)}`,
            Z = await sb.storage.from("bukti").upload(B, _, {
              contentType: _.type,
              upsert: !1,
            });
          if (Z.error) throw new Error(Z.error.message);
          const { error: Q } = await sb.from("documents").insert({
            title: y.title,
            doc_type: y.doc_type,
            project_id: y.project_id || null,
            phase_id: y.phase_id || null,
            transaction_id: v,
            storage_path: B,
            mime_type: _.type,
            size_bytes: _.size,
          });
          if (Q)
            throw (
              await sb.storage.from("bukti").remove([B]),
              new Error(Q.message)
            );
        },
        "Dokumen dimuat naik (sulit).",
      )) && refresh();
    }));
  const b = Object.fromEntries(e.map((m) => [m.id, m]));
  a.querySelector("tbody").onclick = async (m) => {
    const y = m.target.closest("[data-act]");
    if (!y) return;
    const _ = b[y.dataset.id];
    if (y.dataset.act === "open") {
      const w = window.open("", "_blank"),
        v = await signedUrl(_.storage_path);
      v && w
        ? (w.location = v)
        : (w == null || w.close(), toast("Fail tidak dapat dibuka.", "err"));
    }
    if (y.dataset.act === "pub") {
      const w = !_.is_public;
      if (
        w &&
        !(await askConfirm(
          "Terbitkan dokumen?",
          "Pastikan tiada nombor akaun, IC, alamat atau maklumat peribadi lain dalam dokumen ini. Ia boleh dilihat oleh orang awam.",
          {
            okLabel: "Terbitkan",
          },
        ))
      )
        return;
      (await run(
        y,
        () =>
          unwrap(
            sb.rpc("set_document_public", {
              p_id: _.id,
              p_public: w,
            }),
          ),
        w ? "Diterbitkan." : "Ditarik balik.",
      )) && refresh();
    }
    if (y.dataset.act === "del") {
      if (
        !(await askConfirm("Padam dokumen?", `${_.title} akan dipadam terus.`, {
          okLabel: "Padam",
          danger: !0,
        }))
      )
        return;
      (await run(
        y,
        async () => {
          (await unwrap(sb.from("documents").delete().eq("id", _.id)),
            await sb.storage.from("bukti").remove([_.storage_path]));
        },
        "Dipadam.",
      )) && refresh();
    }
  };
}

export { adminDocuments };

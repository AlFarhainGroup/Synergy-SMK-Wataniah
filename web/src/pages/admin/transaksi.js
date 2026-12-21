import { esc, fmtDate, fmtDateTime, rm2, todayMYT } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import {
  askConfirm,
  closeDialog,
  formData,
  openDialog,
  optionsHtml,
  statusTag,
} from "../../lib/ui.js";
import {
  APPROVER_ROLES,
  adminHeading,
  adminNames,
  loadPhases,
  loadProjects,
  myUserId,
  refresh,
  run,
  tabsHtml,
} from "./common.js";
import { hasRole } from "../../state.js";
import { openMatReport } from "./laporan.js";

async function adminTransactions(a, n, t) {
  const e = n[0] || "menunggu";
  let i = sb
    .from("transactions")
    .select("*")
    .order("created_at", {
      ascending: !1,
    })
    .limit(300);
  e !== "semua" && (i = i.eq("status", e));
  const [o, l, d, u] = await Promise.all([
    unwrap(i),
    loadProjects(),
    loadPhases(),
    adminNames(),
  ]);
  if (!t()) return;
  const c = Object.fromEntries(l.map((_) => [_.id, _.name])),
    r = Object.fromEntries(d.map((_) => [_.id, _.phase_no])),
    k = hasRole("ydp", "bendahari", "pic"),
    b = hasRole(...APPROVER_ROLES);
  a.innerHTML = `${adminHeading("Transaksi & kelulusan", "Rekod kutipan, komitmen dan perbelanjaan. Setiap rekod perlu diluluskan oleh pegawai kedua.", (hasRole("ydp", "bendahari", "setiausaha") ? '<button class="secondary" id="mat-report">Laporan kewangan MAT</button> ' : "") + (k ? '<button class="primary" id="new-tx">Rekod transaksi baharu</button>' : ""))}
  ${tabsHtml(
    [
      ["menunggu", "Menunggu kelulusan"],
      ["draf", "Draf"],
      ["diluluskan", "Diluluskan"],
      ["ditolak", "Ditolak"],
      ["dibatalkan", "Dibatalkan"],
      ["semua", "Semua"],
    ],
    e,
    "admin/transaksi",
  )}
  <div class="table-scroll white-card"><table><thead><tr><th>Rujukan</th><th>Tarikh</th><th>Projek / fasa</th><th>Jenis</th><th class="right">Amaun</th><th>Direkod oleh</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>
  ${
    o.length
      ? o
          .map((_) => {
            const w = _.created_by === myUserId(),
              v = [];
            return (
              w &&
                _.status === "draf" &&
                v.push(
                  `<button class="mini" data-act="submit" data-id="${_.id}">Hantar</button>`,
                  `<button class="mini" data-act="edit" data-id="${_.id}">Ubah</button>`,
                  `<button class="mini danger" data-act="del" data-id="${_.id}">Padam</button>`,
                ),
              w &&
                _.status === "menunggu" &&
                v.push(
                  `<button class="mini" data-act="withdraw" data-id="${_.id}">Tarik balik</button>`,
                ),
              b &&
                !w &&
                _.status === "menunggu" &&
                v.push(
                  `<button class="mini ok" data-act="approve" data-id="${_.id}">Luluskan</button>`,
                  `<button class="mini danger" data-act="reject" data-id="${_.id}">Tolak</button>`,
                ),
              b &&
                _.status === "menunggu" &&
                w &&
                v.push('<small class="fine">Perlu pelulus lain</small>'),
              b &&
                _.status === "diluluskan" &&
                v.push(
                  `<button class="mini danger" data-act="void" data-id="${_.id}">Batalkan</button>`,
                ),
              `<tr><td><button class="link" data-act="view" data-id="${_.id}">${esc(_.ref_no)}</button></td><td>${fmtDate(_.txn_date)}</td>
      <td>${esc(c[_.project_id] || "")}${_.phase_id ? " · Fasa " + esc(r[_.phase_id]) : ""}</td>
      <td>${esc(LABELS.txn_type[_.txn_type])}${_.source_category ? "<br><small>" + esc(LABELS.source[_.source_category]) + "</small>" : ""}</td>
      <td class="right">${rm2(_.amount)}</td><td>${esc(u[_.created_by] || "—")}</td><td>${statusTag("tx_status", _.status)}</td><td class="acts">${v.join(" ")}</td></tr>`
            );
          })
          .join("")
      : '<tr><td colspan="8">Tiada rekod.</td></tr>'
  }
  </tbody></table></div>`;
  const m = Object.fromEntries(o.map((_) => [_.id, _])),
    y = a.querySelector("#new-tx");
  const mr = a.querySelector("#mat-report");
  mr && (mr.onclick = openMatReport);
  (y && (y.onclick = () => openTxnForm(l, d)),
    (a.querySelector("tbody").onclick = async (_) => {
      const w = _.target.closest("[data-act]");
      if (!w) return;
      const v = m[w.dataset.id],
        E = w.dataset.act;
      if (E === "view") return openTxnDetail(v, c, r, u);
      if (E === "edit") return openTxnForm(l, d, v);
      if (
        (E === "submit" &&
          (await run(
            w,
            () =>
              unwrap(
                sb.rpc("submit_transaction", {
                  p_id: v.id,
                }),
              ),
            "Dihantar untuk kelulusan.",
          )) &&
          refresh(),
        E === "withdraw" &&
          (await run(
            w,
            () =>
              unwrap(
                sb
                  .from("transactions")
                  .update({
                    status: "draf",
                  })
                  .eq("id", v.id),
              ),
            "Ditarik balik ke draf.",
          )) &&
          refresh(),
        E === "del" &&
          (await askConfirm("Padam draf?", `${v.ref_no} akan dipadam.`, {
            okLabel: "Padam",
            danger: !0,
          })) &&
          (await run(
            w,
            () => unwrap(sb.from("transactions").delete().eq("id", v.id)),
            "Draf dipadam.",
          )) &&
          refresh(),
        E === "approve")
      ) {
        const B = await unwrap(
            sb.rpc("fund_position", {
              p_project: v.project_id,
              p_phase: v.phase_id,
            }),
          ),
          Z = (B == null ? void 0 : B[0]) || {},
          Q = await askConfirm(
            `Luluskan ${v.ref_no}?`,
            `${LABELS.txn_type[v.txn_type]} ${rm2(v.amount)} · ${c[v.project_id]}${v.phase_id ? " Fasa " + r[v.phase_id] : ""}. Baki semasa: ${rm2(Z.baki)}. Pastikan bukti dan penyata bank telah disemak.`,
            {
              okLabel: "Luluskan",
              withNote: !0,
              noteLabel: "Nota semakan (pilihan)",
            },
          );
        Q !== null &&
          (await run(
            w,
            () =>
              unwrap(
                sb.rpc("review_transaction", {
                  p_id: v.id,
                  p_approve: !0,
                  p_note: Q || null,
                }),
              ),
            "Diluluskan.",
          )) &&
          refresh();
      }
      if (E === "reject") {
        const B = await askConfirm(
          `Tolak ${v.ref_no}?`,
          "Nyatakan sebab supaya perekod boleh membetulkan.",
          {
            okLabel: "Tolak",
            withNote: !0,
            noteLabel: "Sebab penolakan",
            noteRequired: !0,
            danger: !0,
          },
        );
        B &&
          (await run(
            w,
            () =>
              unwrap(
                sb.rpc("review_transaction", {
                  p_id: v.id,
                  p_approve: !1,
                  p_note: B,
                }),
              ),
            "Ditolak.",
          )) &&
          refresh();
      }
      if (E === "void") {
        const B = await askConfirm(
          `Batalkan ${v.ref_no}?`,
          "Rekod kekal dalam jejak audit dan dipaparkan sebagai dibatalkan kepada ibu bapa.",
          {
            okLabel: "Batalkan rekod",
            withNote: !0,
            noteLabel: "Sebab pembatalan",
            noteRequired: !0,
            danger: !0,
          },
        );
        B &&
          (await run(
            w,
            () =>
              unwrap(
                sb.rpc("void_transaction", {
                  p_id: v.id,
                  p_reason: B,
                }),
              ),
            "Rekod dibatalkan.",
          )) &&
          refresh();
      }
    }));
}

function openTxnDetail(a, n, t, e) {
  const i = (o, l) =>
    l ? `<li><span>${esc(o)}</span><b>${esc(l)}</b></li>` : "";
  openDialog(
    "BUTIRAN TRANSAKSI",
    `<h2>${esc(a.ref_no)}</h2><div class="detail-stat"><span>${esc(LABELS.txn_type[a.txn_type])}</span><strong>${rm2(a.amount)}</strong>${statusTag("tx_status", a.status)}</div>
  <ul class="detail-list">${i("Projek", n[a.project_id])}${i("Fasa", a.phase_id ? "Fasa " + t[a.phase_id] : "")}${i("Sumber", LABELS.source[a.source_category])}
  ${i("Tarikh", fmtDate(a.txn_date))}${i("Rujukan bank", a.bank_ref)}${i("Catatan awam", a.public_note)}${i("Nota dalaman", a.internal_note)}
  ${i("Direkod oleh", e[a.created_by])}${i("Dihantar", a.submitted_at && fmtDateTime(a.submitted_at))}${i("Disemak oleh", e[a.reviewed_by])}
  ${i("Tarikh semakan", a.reviewed_at && fmtDateTime(a.reviewed_at))}${i("Nota semakan", a.review_note)}${i("Dibatalkan oleh", e[a.voided_by])}${i("Sebab batal", a.void_reason)}</ul>`,
  );
}

function openTxnForm(a, n, t = null) {
  const e = openDialog(
      t ? "UBAH DRAF" : "TRANSAKSI BAHARU",
      `<h2>${t ? esc(t.ref_no) : "Rekod transaksi"}</h2>
  <form id="tx-form">
    <label for="tx-project">Projek</label><select id="tx-project" name="project_id" required ${t ? "disabled" : ""}>${a.map((k) => `<option value="${k.id}" ${(t == null ? void 0 : t.project_id) === k.id ? "selected" : ""}>${esc(k.name)}</option>`).join("")}</select>
    <label for="tx-phase">Fasa</label><select id="tx-phase" name="phase_id" ${t ? "disabled" : ""}></select>
    <label for="tx-type">Jenis</label><select id="tx-type" name="txn_type" required ${t ? "disabled" : ""}>${optionsHtml(LABELS.txn_type, (t == null ? void 0 : t.txn_type) || "kutipan")}</select>
    <div id="tx-src-wrap"><label for="tx-src">Sumber kutipan</label><select id="tx-src" name="source_category" ${t ? "disabled" : ""}>${optionsHtml(LABELS.source, (t == null ? void 0 : t.source_category) || "derma")}</select></div>
    <label for="tx-amount">Amaun (RM)</label><input id="tx-amount" name="amount" type="number" min="0.01" step="0.01" required inputmode="decimal" value="${t ? esc(t.amount) : ""}">
    <label for="tx-date">Tarikh transaksi</label><input id="tx-date" name="txn_date" type="date" required value="${esc((t == null ? void 0 : t.txn_date) || todayMYT())}">
    <label for="tx-bank">Rujukan bank / resit</label><input id="tx-bank" name="bank_ref" maxlength="120" value="${esc((t == null ? void 0 : t.bank_ref) || "")}">
    <label for="tx-pub">Catatan untuk ibu bapa (tanpa data peribadi)</label><input id="tx-pub" name="public_note" maxlength="300" value="${esc((t == null ? void 0 : t.public_note) || "")}" placeholder="Contoh: Kutipan derma ibu bapa Disember">
    <label for="tx-int">Nota dalaman</label><textarea id="tx-int" name="internal_note" rows="2" maxlength="2000">${esc((t == null ? void 0 : t.internal_note) || "")}</textarea>
    <p class="fine" id="tx-pos"></p>
    <div class="actions" style="margin-top:16px"><button class="secondary" type="submit" value="draf">Simpan draf</button><button class="primary" type="submit" value="menunggu">${t ? "Simpan & hantar" : "Hantar untuk kelulusan"}</button></div>
  </form>`,
    ),
    i = e.querySelector("#tx-form"),
    o = e.querySelector("#tx-project"),
    l = e.querySelector("#tx-phase"),
    d = e.querySelector("#tx-type"),
    u = () => {
      const k = n.filter((b) => b.project_id === o.value);
      l.innerHTML =
        '<option value="">Peringkat projek (tiada fasa)</option>' +
        k
          .map(
            (b) =>
              `<option value="${b.id}" ${(t == null ? void 0 : t.phase_id) === b.id ? "selected" : ""}>Fasa ${b.phase_no}${b.name && b.name !== "Fasa " + b.phase_no ? " · " + esc(b.name) : ""}</option>`,
          )
          .join("");
    },
    c = async () => {
      var b;
      const k =
        (b = await unwrap(
          sb.rpc("fund_position", {
            p_project: o.value,
            p_phase: l.value || null,
          }),
        )) == null
          ? void 0
          : b[0];
      k &&
        (e.querySelector("#tx-pos").textContent =
          `Kedudukan diluluskan: kutipan ${rm2(k.kutipan)} · perbelanjaan ${rm2(k.perbelanjaan)} · komitmen ${rm2(k.komitmen)} · baki ${rm2(k.baki)}`);
    },
    r = () => (e.querySelector("#tx-src-wrap").hidden = d.value !== "kutipan");
  ((o.onchange = () => {
    (u(), c());
  }),
    (l.onchange = c),
    (d.onchange = r),
    u(),
    r(),
    c(),
    (i.onsubmit = async (k) => {
      k.preventDefault();
      const b = k.submitter,
        m = formData(i),
        y = (b == null ? void 0 : b.value) || "draf";
      (await run(
        b,
        async () => {
          t
            ? (await unwrap(
                sb
                  .from("transactions")
                  .update({
                    amount: Number(m.amount),
                    txn_date: m.txn_date,
                    bank_ref: m.bank_ref || null,
                    public_note: m.public_note || null,
                    internal_note: m.internal_note || null,
                  })
                  .eq("id", t.id),
              ),
              y === "menunggu" &&
                (await unwrap(
                  sb.rpc("submit_transaction", {
                    p_id: t.id,
                  }),
                )))
            : await unwrap(
                sb.from("transactions").insert({
                  project_id: m.project_id,
                  phase_id: m.phase_id || null,
                  txn_type: m.txn_type,
                  source_category:
                    m.txn_type === "kutipan" ? m.source_category : null,
                  amount: Number(m.amount),
                  txn_date: m.txn_date,
                  bank_ref: m.bank_ref || null,
                  public_note: m.public_note || null,
                  internal_note: m.internal_note || null,
                  status: y,
                }),
              );
        },
        y === "menunggu"
          ? "Dihantar untuk kelulusan pegawai kedua."
          : "Draf disimpan.",
      )) && (closeDialog(), refresh());
    }));
}

export { adminTransactions, openTxnDetail, openTxnForm };

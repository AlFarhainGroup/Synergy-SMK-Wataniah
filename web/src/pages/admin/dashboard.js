import { esc, fmtDate, rm } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { tag } from "../../lib/ui.js";
import { APPROVER_ROLES, adminHeading, countOf, myUserId } from "./common.js";
import { hasRole, state } from "../../state.js";
import { MFA_ROLES, mfaOn } from "../../lib/mfa.js";

async function adminDashboard(a, n, t) {
  const e = myUserId(),
    i = [];
  (hasRole(...APPROVER_ROLES) &&
    i.push([
      "Menunggu kelulusan anda",
      countOf(
        sb
          .from("transactions")
          .select("id", {
            count: "exact",
            head: !0,
          })
          .eq("status", "menunggu")
          .neq("created_by", e),
      ),
      "#admin/transaksi/menunggu",
    ]),
    hasRole("ydp", "bendahari", "pic") &&
      (i.push([
        "Draf anda",
        countOf(
          sb
            .from("transactions")
            .select("id", {
              count: "exact",
              head: !0,
            })
            .eq("status", "draf")
            .eq("created_by", e),
        ),
        "#admin/transaksi/draf",
      ]),
      i.push([
        "Rekod anda ditolak",
        countOf(
          sb
            .from("transactions")
            .select("id", {
              count: "exact",
              head: !0,
            })
            .eq("status", "ditolak")
            .eq("created_by", e),
        ),
        "#admin/transaksi/ditolak",
      ])),
    hasRole(...APPROVER_ROLES) &&
      i.push([
        "Notis sumbangan baru",
        countOf(
          sb
            .from("donation_notices")
            .select("id", {
              count: "exact",
              head: !0,
            })
            .eq("status", "baru"),
        ),
        "#admin/sumbangan",
      ]),
    hasRole("aduan_penyaring", "ydp", "pengetua") &&
      (i.push([
        "Aduan belum disaring",
        countOf(
          sb
            .from("complaints")
            .select("id", {
              count: "exact",
              head: !0,
            })
            .eq("status", "baru"),
        ),
        "#admin/aduan",
      ]),
      i.push([
        "Aduan melepasi tempoh",
        countOf(
          sb
            .from("complaints")
            .select("id", {
              count: "exact",
              head: !0,
            })
            .lt("due_at", new Date().toISOString())
            .not("status", "in", "(selesai,ditutup)"),
        ),
        "#admin/aduan",
      ])),
    hasRole("kedai", "bendahari") &&
      i.push([
        "Pesanan menunggu pengesahan bayaran",
        countOf(
          sb
            .from("orders")
            .select("id", {
              count: "exact",
              head: !0,
            })
            .eq("status", "bayaran_dihantar"),
        ),
        "#admin/kedai/pesanan",
      ]));
  // ADM-05: MAT tasks due within 7 days that are not done.
  if (hasRole("ydp", "setiausaha", "pic")) {
    const week = new Date(Date.now() + 7 * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
    i.push([
      "Tugasan MAT perlu siap minggu ini",
      countOf(sb.from("tasks").select("id", { count: "exact", head: !0 }).lte("due_date", week).neq("status", "selesai")),
      "#admin/tugasan",
    ]);
  }
  // DOC-03: approved spending should have at least one receipt or invoice.
  const noEvidence = hasRole("ydp", "bendahari", "setiausaha") ? spendingWithoutEvidence().catch(() => null) : null;
  if (noEvidence) i.push(["Perbelanjaan tanpa resit / invois", noEvidence.then((x) => x && x.length), "#admin/dokumen"]);
  const o = await Promise.all(i.map((l) => l[1]));
  const missing = noEvidence ? await noEvidence : null;
  t() &&
    (a.innerHTML = `${adminHeading(`Selamat datang, ${state.profile.full_name}`, "Perkara yang memerlukan tindakan anda.")}
  ${hasRole(...MFA_ROLES) && state.mfa && !mfaOn() ? `<div class="note" style="margin-bottom:18px"><strong>Lindungi akaun anda</strong><p>Peranan anda boleh meluluskan transaksi atau mengurus pengguna. Aktifkan pengesahan dua langkah di <a href="#admin/akaun">Akaun saya</a> (PRD ADM-06).</p></div>` : ""}
  <div class="metrics-grid">${i.map((l, d) => `<a class="metric link ${o[d] > 0 ? "attn" : ""}" href="${l[2]}"><span>${esc(l[0])}</span><b>${o[d] ?? "—"}</b></a>`).join("") || "<p>Tiada tugasan khusus untuk peranan anda.</p>"}</div>
  ${
    missing && missing.length
      ? `<div class="white-card" style="margin-bottom:18px"><h2>Perbelanjaan diluluskan tanpa bukti</h2><p class="fine">Muat naik resit atau invois di <a href="#admin/dokumen">Dokumen</a> dan pautkan kepada transaksi ini (PRD DOC-03).</p>
    <ul class="detail-list">${missing.slice(0, 10).map((x) => `<li><span>${esc(x.ref_no)} · ${fmtDate(x.txn_date)}</span><b>${rm(x.amount)}</b></li>`).join("")}</ul>
    ${missing.length > 10 ? `<p class="fine">dan ${missing.length - 10} lagi.</p>` : ""}</div>`
      : ""
  }
  <div class="white-card"><h2>Peranan anda</h2><p>${state.profile.roles.map((l) => tag(LABELS.roles[l] || l)).join(" ")}</p>
  <ul class="impact-list"><li>Setiap transaksi perlu diluluskan oleh pegawai <b>yang berbeza</b> daripada yang merekodnya.</li>
  <li>Rekod yang diluluskan tidak boleh diubah. Jika tersilap, batalkan dengan sebab dan rekod semula.</li>
  <li>Perbelanjaan dan komitmen tidak boleh melebihi baki fasa/projek yang diluluskan.</li>
  <li>Semua perubahan direkod dalam log audit.</li></ul></div>`);
}

async function spendingWithoutEvidence() {
  const [spend, docs] = await Promise.all([
    unwrap(sb.from("transactions").select("id,ref_no,amount,txn_date").eq("status", "diluluskan").in("txn_type", ["perbelanjaan", "bayar_komitmen"]).order("txn_date")),
    unwrap(sb.from("documents").select("transaction_id,doc_type").in("doc_type", ["resit", "invois"])),
  ]);
  const has = new Set(docs.map((d) => d.transaction_id).filter(Boolean));
  return spend.filter((t) => !has.has(t.id));
}

export { adminDashboard };

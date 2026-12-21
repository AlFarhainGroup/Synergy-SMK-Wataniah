import { esc } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb } from "../../lib/supabase.js";
import { tag } from "../../lib/ui.js";
import { APPROVER_ROLES, adminHeading, countOf, myUserId } from "./common.js";
import { hasRole, state } from "../../state.js";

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
  const o = await Promise.all(i.map((l) => l[1]));
  t() &&
    (a.innerHTML = `${adminHeading(`Selamat datang, ${state.profile.full_name}`, "Perkara yang memerlukan tindakan anda.")}
  <div class="metrics-grid">${i.map((l, d) => `<a class="metric link ${o[d] > 0 ? "attn" : ""}" href="${l[2]}"><span>${esc(l[0])}</span><b>${o[d] ?? "—"}</b></a>`).join("") || "<p>Tiada tugasan khusus untuk peranan anda.</p>"}</div>
  <div class="white-card"><h2>Peranan anda</h2><p>${state.profile.roles.map((l) => tag(LABELS.roles[l] || l)).join(" ")}</p>
  <ul class="impact-list"><li>Setiap transaksi perlu diluluskan oleh pegawai <b>yang berbeza</b> daripada yang merekodnya.</li>
  <li>Rekod yang diluluskan tidak boleh diubah. Jika tersilap, batalkan dengan sebab dan rekod semula.</li>
  <li>Perbelanjaan dan komitmen tidak boleh melebihi baki fasa/projek yang diluluskan.</li>
  <li>Semua perubahan direkod dalam log audit.</li></ul></div>`);
}

export { adminDashboard };

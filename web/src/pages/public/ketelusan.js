import { esc, rm, sumBy } from "../../lib/format.js";
import { sb, unwrap } from "../../lib/supabase.js";
import {
  docListHtml,
  pageHeading,
  sourceBarsHtml,
  txnTableHtml,
} from "./shared.js";

async function viewKetelusan(a, n, t) {
  const [e, i, o] = await Promise.all([
      unwrap(sb.from("public_project_summary").select("*").order("sort")),
      unwrap(sb.from("public_source_summary").select("*")),
      unwrap(
        sb
          .from("public_documents")
          .select("*")
          .order("published_at", {
            ascending: !1,
          })
          .limit(50),
      ),
    ]),
    l = n[0] || "";
  let d = sb
    .from("public_transactions")
    .select("*")
    .order("txn_date", {
      ascending: !1,
    })
    .limit(300);
  l && (d = d.eq("project_slug", l));
  const u = await unwrap(d),
    c = await docListHtml(o);
  t() &&
    ((a.innerHTML = `${pageHeading("KUTIPAN DAN PENGGUNAAN DANA", "Rekod & ketelusan", "Ringkasan untuk pemantauan ibu bapa; bukan akses perbankan.")}
  <div class="table-scroll white-card"><table><thead><tr><th>Projek</th><th class="right">Bajet</th><th class="right">Kutipan</th><th class="right">Perbelanjaan</th><th class="right">Komitmen</th><th class="right">Baki</th></tr></thead><tbody>
  ${e.map((r) => `<tr><td><a href="#projek/${esc(r.slug)}">${esc(r.name)}</a></td><td class="right">${r.is_fund ? "—" : rm(r.budget)}</td><td class="right">${rm(r.kutipan)}</td><td class="right">${rm(r.perbelanjaan)}</td><td class="right">${rm(r.komitmen)}</td><td class="right"><b>${rm(r.baki)}</b></td></tr>`).join("")}
  <tr class="total"><td>Jumlah</td><td class="right">${rm(
    sumBy(
      e.filter((r) => !r.is_fund),
      "budget",
    ),
  )}</td><td class="right">${rm(sumBy(e, "kutipan"))}</td><td class="right">${rm(sumBy(e, "perbelanjaan"))}</td><td class="right">${rm(sumBy(e, "komitmen"))}</td><td class="right">${rm(sumBy(e, "baki"))}</td></tr>
  </tbody></table></div>
  <div class="section-heading"><div><h2>Sumber dana</h2><p>Sumbangan, tajaan, jualan dan yuran direkod berasingan.</p></div></div>
  <div class="white-card">${sourceBarsHtml(i)}</div>
  <div class="section-heading"><div><h2>Aliran kawalan kewangan</h2><p>Setiap transaksi melalui tiga peringkat sebelum dipaparkan.</p></div></div>
  <div class="control-grid"><article class="white-card"><h3>1. Rekod & bukti</h3><p>Bendahari atau PIC merekod kutipan, sebut harga, invois dan rujukan bank.</p></article>
  <article class="white-card"><h3>2. Semakan & kelulusan</h3><p>Pegawai kedua (YDP atau Bendahari) yang berbeza meluluskan. Sistem menghalang seseorang meluluskan rekod sendiri dan menghalang perbelanjaan melebihi baki fasa.</p></article>
  <article class="white-card"><h3>3. Rekonsiliasi & audit</h3><p>Rekod dipadankan dengan penyata bank. Setiap perubahan disimpan dalam log audit; rekod diluluskan tidak boleh diubah, hanya dibatalkan dengan sebab.</p></article></div>
  <div class="section-heading"><div><h2>Semua transaksi diluluskan</h2><p>Termasuk rekod yang dibatalkan, untuk jejak penuh.</p></div>
  <select id="tx-filter" aria-label="Tapis projek" style="max-width:320px"><option value="">Semua projek</option>${e.map((r) => `<option value="${esc(r.slug)}" ${r.slug === l ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select></div>
  ${txnTableHtml(u, !0)}
  <div class="section-heading"><div><h2>Dokumen diterbitkan</h2><p>Bukti yang telah disemak dan dilindungi data peribadi.</p></div></div>
  <div class="white-card">${c}</div>`),
    (a.querySelector("#tx-filter").onchange = (r) => {
      location.hash =
        "ketelusan" + (r.target.value ? "/" + r.target.value : "");
    }));
}

export { viewKetelusan };

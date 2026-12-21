import { esc, rm2 } from "../../lib/format.js";
import { publicUrl, sb, unwrap } from "../../lib/supabase.js";
import { formData, openDialog, toast } from "../../lib/ui.js";
import { pageHeading } from "./shared.js";
import { privacyHtml } from "./privacy.js";
import { state } from "../../state.js";

async function viewKedai(a, n, t) {
  const e = state.settings.kedai || {};
  if (!e.dibuka) {
    a.innerHTML = `${pageHeading("PENJANAAN DANA PIBG", "Kedai PIBG", "Saluran jualan yang direkod secara berasingan daripada sumbangan.")}
    <article class="empty-state"><span class="step">▧</span><h2>Katalog belum dibuka</h2><p>${esc(e.nota || "Produk dan harga belum disahkan.")}</p><button class="secondary" data-go="pengesahan">Lihat keperluan pengesahan</button></article>`;
    return;
  }
  const i = await unwrap(sb.from("public_products").select("*").order("sort"));
  if (!t()) return;
  const o = new Map(),
    l = () => {
      const d = [...o.entries()]
          .map(([r, k]) => ({
            p: i.find((b) => b.id === r),
            qty: k,
          }))
          .filter((r) => r.p),
        u = d.reduce((r, k) => r + k.p.price * k.qty, 0);
      a.querySelector("#cart").innerHTML = d.length
        ? `${d.map((r) => `<div class="cart-row"><span>${esc(r.p.name)} × ${r.qty}</span><b>${rm2(r.p.price * r.qty)}</b></div>`).join("")}
         <div class="budget-total"><b>Jumlah</b><strong>${rm2(u)}</strong></div><button class="primary full" id="checkout">Teruskan pesanan</button>`
        : '<p class="fine">Troli kosong. Pilih produk di sebelah.</p>';
      const c = a.querySelector("#checkout");
      c && (c.onclick = () => openOrderForm(d, u));
    };
  ((a.innerHTML = `${pageHeading("PENJANAAN DANA PIBG", "Kedai PIBG", "Setiap jualan direkod dan lebihannya disalurkan ke Dana Kecemerlangan.")}
  <div class="shop"><div class="product-grid">${
    i.length
      ? i
          .map(
            (d) => `<article class="product">
    ${d.image_path ? `<img src="${esc(publicUrl("kedai", d.image_path))}" alt="${esc(d.name)}" loading="lazy">` : '<div class="img-ph">▧</div>'}
    <h3>${esc(d.name)}</h3><p>${esc(d.description || "")}</p>
    <div class="project-budget"><b>${rm2(d.price)}</b><span class="fine">${d.stock > 0 ? `Stok: ${d.stock}` : "Habis stok"}</span></div>
    <div class="qty"><label for="q-${esc(d.id)}">Kuantiti</label><input id="q-${esc(d.id)}" type="number" min="0" max="${Math.min(d.stock, d.max_per_order)}" value="0" data-pid="${esc(d.id)}" ${d.stock > 0 ? "" : "disabled"}></div>
  </article>`,
          )
          .join("")
      : "<p>Tiada produk buat masa ini.</p>"
  }</div>
  <aside class="white-card cart"><h2>Troli</h2><div id="cart"></div><p class="fine">${esc(e.cara_ambil || "")}</p><button class="text-button" data-go="semak">Semak status pesanan</button></aside></div>`),
    a.querySelectorAll("[data-pid]").forEach((d) => {
      d.oninput = () => {
        const u = Math.max(
          0,
          Math.min(Number(d.max), Math.floor(Number(d.value) || 0)),
        );
        (u > 0 ? o.set(d.dataset.pid, u) : o.delete(d.dataset.pid), l());
      };
    }),
    l());
}

function openOrderForm(a, n) {
  const t = openDialog(
    "PESANAN KEDAI PIBG",
    `<h2>Butiran pesanan</h2><p class="muted">Jumlah: <b>${rm2(n)}</b>. Bayaran dibuat ke akaun rasmi PIBG selepas pesanan dihantar.</p>
  <form id="order-form"><label for="o-name">Nama penuh</label><input id="o-name" name="name" required minlength="2" maxlength="120" autocomplete="name">
  <label for="o-phone">No. telefon</label><input id="o-phone" name="phone" required minlength="8" maxlength="30" inputmode="tel" autocomplete="tel">
  <label for="o-ful">Cara terima</label><select id="o-ful" name="fulfilment"><option value="ambil_sekolah">Ambil di sekolah</option><option value="serah_kepada_anak">Serah kepada anak di sekolah</option></select>
  <label for="o-student">Nama & kelas anak (jika diserahkan kepada anak)</label><input id="o-student" name="student" maxlength="160">
  <label for="o-notes">Catatan (pilihan)</label><input id="o-notes" name="notes" maxlength="500">
  <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    ${privacyHtml("kedai")}
  <button class="primary full" type="submit" style="margin-top:18px">Hantar pesanan</button></form>`,
  );
  t.querySelector("#order-form").onsubmit = async (e) => {
    e.preventDefault();
    const i = formData(e.target),
      o = e.target.querySelector("button[type=submit]");
    o.disabled = !0;
    try {
      const l = await unwrap(
          sb.rpc("place_order", {
            p_items: a.map((u) => ({
              product_id: u.p.id,
              qty: u.qty,
            })),
            p_name: i.name,
            p_phone: i.phone,
            p_fulfilment: i.fulfilment,
            p_student_note: i.student || null,
            p_notes: i.notes || null,
            p_website: i.website || null,
          }),
        ),
        d = state.settings.bayaran || {};
      (openDialog(
        "PESANAN DITERIMA",
        `<h2>No. pesanan: ${esc(l.order_no)}</h2>
        <div class="code-box"><span>Kod semakan (simpan kod ini)</span><strong>${esc(l.token)}</strong></div>
        <p>Jumlah perlu dibayar: <b>${rm2(l.total)}</b></p>
        ${d.disahkan ? `<p>Bayar ke <b>${esc(d.nama_akaun || "")}</b> · ${esc(d.bank || "")} · ${esc(d.no_akaun || "")}. Gunakan <b>${esc(l.order_no)}</b> sebagai rujukan.</p>` : "<p>Maklumat bayaran akan diberikan oleh pengurus Kedai.</p>"}
        <p class="muted">Selepas membayar, masukkan rujukan bayaran di halaman <a href="#semak">Semak status</a> menggunakan no. pesanan dan kod semakan.</p>
        <button class="primary full" data-go="semak">Pergi ke Semak status</button>`,
      ),
        location.hash === "#kedai" &&
          viewKedai(document.getElementById("main"), [], () => !0));
    } catch (l) {
      (toast(l.message, "err"), (o.disabled = !1));
    }
  };
}

export { viewKedai, openOrderForm };

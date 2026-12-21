import { esc, fmtDateTime, rm2, safeFileName } from "../../lib/format.js";
import { publicUrl, sb, unwrap } from "../../lib/supabase.js";
import {
  askConfirm,
  closeDialog,
  formData,
  openDialog,
  statusTag,
  tag,
} from "../../lib/ui.js";
import { adminHeading, refresh, run, tabsHtml } from "./common.js";
import { hasRole } from "../../state.js";

async function adminShop(a, n, t) {
  const e = n[0] || "pesanan",
    i = hasRole("kedai");
  let o = "";
  if (e === "produk") {
    const r = await unwrap(sb.from("products").select("*").order("sort"));
    if (!t()) return;
    ((o = `${i ? '<button class="primary" id="new-prod" style="margin-bottom:14px">Tambah produk</button>' : ""}
    <div class="table-scroll white-card"><table><thead><tr><th>Produk</th><th class="right">Harga</th><th class="right">Kos</th><th class="right">Stok</th><th>Status</th><th></th></tr></thead><tbody>
    ${
      r
        .map(
          (
            m,
          ) => `<tr><td><b>${esc(m.name)}</b><br><small>${esc(m.sku || "")} ${esc(m.category || "")}</small></td><td class="right">${rm2(m.price)}</td><td class="right">${rm2(m.unit_cost)}</td>
    <td class="right">${m.stock}</td><td>${m.active ? tag("Aktif", "ok") : tag("Tidak aktif")}</td><td>${i ? `<button class="mini" data-prod="${m.id}">Ubah</button>` : ""}</td></tr>`,
        )
        .join("") || '<tr><td colspan="6">Tiada produk.</td></tr>'
    }</tbody></table></div>`),
      (a.innerHTML = shopShell(e, o)));
    const k = Object.fromEntries(r.map((m) => [m.id, m])),
      b = a.querySelector("#new-prod");
    (b && (b.onclick = () => openProductForm(null)),
      (a.querySelector("tbody").onclick = (m) => {
        const y = m.target.closest("[data-prod]");
        y && openProductForm(k[y.dataset.prod]);
      }));
    return;
  }
  if (e === "laporan") {
    const r = await unwrap(
      sb.from("shop_report").select("*").order("bulan", {
        ascending: !1,
      }),
    );
    if (!t()) return;
    a.innerHTML = shopShell(
      e,
      `<div class="table-scroll white-card"><table><thead><tr><th>Bulan</th><th class="right">Pesanan</th><th class="right">Hasil jualan</th><th class="right">Kos produk</th><th class="right">Lebihan ke Dana Kecemerlangan</th></tr></thead><tbody>
    ${
      r
        .map(
          (k) =>
            `<tr><td>${esc(
              new Date(k.bulan + "T00:00:00").toLocaleDateString("ms-MY", {
                month: "long",
                year: "numeric",
              }),
            )}</td><td class="right">${k.bil_pesanan}</td><td class="right">${rm2(k.hasil)}</td><td class="right">${rm2(k.kos)}</td><td class="right"><b>${rm2(k.lebihan)}</b></td></tr>`,
        )
        .join("") || '<tr><td colspan="5">Belum ada jualan disahkan.</td></tr>'
    }
    </tbody></table></div><p class="fine">Hasil jualan direkod sebagai transaksi kutipan "Jualan produk" ke Dana Kecemerlangan selepas bayaran disahkan dan diluluskan.</p>`,
    );
    return;
  }
  const l = n[1] || "aktif";
  let d = sb
    .from("orders")
    .select("*, order_items(*)")
    .order("created_at", {
      ascending: !1,
    })
    .limit(300);
  l === "aktif" && (d = d.not("status", "in", "(selesai,dibatalkan)"));
  const u = await unwrap(d);
  if (!t()) return;
  a.innerHTML = shopShell(
    e,
    `${tabsHtml(
      [
        ["pesanan/aktif", "Aktif"],
        ["pesanan/semua", "Semua"],
      ],
      "pesanan/" + l,
      "admin/kedai",
    )}
  <div class="table-scroll white-card"><table><thead><tr><th>No.</th><th>Tarikh</th><th>Pelanggan</th><th class="right">Jumlah</th><th>Rujukan bayaran</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>
  ${
    u
      .map(
        (
          r,
        ) => `<tr><td><button class="link" data-view="${r.id}">${esc(r.order_no)}</button></td><td>${fmtDateTime(r.created_at)}</td><td>${esc(r.customer_name)}<br><small>${esc(r.customer_phone)}</small></td>
    <td class="right">${rm2(r.total)}</td><td>${esc(r.payment_ref || "—")}</td><td>${statusTag("order_status", r.status)}</td>
    <td class="acts">${["menunggu_bayaran", "bayaran_dihantar"].includes(r.status) ? `<button class="mini ok" data-pay="${r.id}">Sahkan bayaran</button><button class="mini danger" data-st="dibatalkan" data-id="${r.id}">Batal</button>` : ""}
    ${r.status === "dibayar" ? `<button class="mini" data-st="sedia" data-id="${r.id}">Sedia</button>` : ""}${["dibayar", "sedia"].includes(r.status) ? `<button class="mini ok" data-st="selesai" data-id="${r.id}">Selesai</button>` : ""}</td></tr>`,
      )
      .join("") || '<tr><td colspan="7">Tiada pesanan.</td></tr>'
  }
  </tbody></table></div>`,
  );
  const c = Object.fromEntries(u.map((r) => [r.id, r]));
  a.querySelector("tbody").onclick = async (r) => {
    const k = r.target.closest("[data-view],[data-pay],[data-st]");
    if (k) {
      if (k.dataset.view) {
        const b = c[k.dataset.view];
        openDialog(
          "PESANAN",
          `<h2>${esc(b.order_no)}</h2><ul class="detail-list"><li><span>Pelanggan</span><b>${esc(b.customer_name)} · ${esc(b.customer_phone)}</b></li>
      <li><span>Cara terima</span><b>${b.fulfilment === "ambil_sekolah" ? "Ambil di sekolah" : "Serah kepada anak"}</b></li>${b.student_note ? `<li><span>Anak / kelas</span><b>${esc(b.student_note)}</b></li>` : ""}${b.notes ? `<li><span>Catatan</span><b>${esc(b.notes)}</b></li>` : ""}
      ${b.order_items.map((m) => `<li><span>${esc(m.name)} × ${m.qty}</span><b>${rm2(m.unit_price * m.qty)}</b></li>`).join("")}<li><span>Jumlah</span><b>${rm2(b.total)}</b></li></ul>`,
        );
      }
      if (k.dataset.pay) {
        const b = c[k.dataset.pay],
          m = await askConfirm(
            `Sahkan bayaran ${b.order_no}?`,
            `Pastikan ${rm2(b.total)} telah masuk ke akaun PIBG. Transaksi kutipan akan dicipta dan perlu diluluskan oleh pegawai lain.`,
            {
              okLabel: "Sahkan bayaran",
              withNote: !0,
              noteLabel: "Rujukan dalam penyata bank",
              noteRequired: !0,
            },
          );
        m &&
          (await run(
            k,
            () =>
              unwrap(
                sb.rpc("confirm_order_payment", {
                  p_order: b.id,
                  p_bank_ref: m,
                }),
              ),
            "Bayaran disahkan.",
          )) &&
          refresh();
      }
      if (k.dataset.st) {
        const b = k.dataset.st;
        if (
          b === "dibatalkan" &&
          !(await askConfirm("Batalkan pesanan?", "Stok akan dipulangkan.", {
            okLabel: "Batalkan",
            danger: !0,
          }))
        )
          return;
        (await run(
          k,
          () =>
            unwrap(
              sb.rpc("set_order_status", {
                p_order: k.dataset.id,
                p_status: b,
              }),
            ),
          "Status dikemas kini.",
        )) && refresh();
      }
    }
  };
}

function shopShell(a, n) {
  return `${adminHeading("Kedai PIBG", "Produk, pesanan dan laporan jualan. Bayaran disahkan secara manual dengan penyata bank.")}
  ${tabsHtml(
    [
      ["pesanan", "Pesanan"],
      ["produk", "Produk"],
      ["laporan", "Laporan jualan"],
    ],
    a,
    "admin/kedai",
  )}${n}`;
}

function openProductForm(a) {
  const t = openDialog(
    a ? "UBAH PRODUK" : "PRODUK BAHARU",
    `<h2>${esc((a == null ? void 0 : a.name) || "Produk baharu")}</h2><form id="pr-form">
    <label for="pr-name">Nama</label><input id="pr-name" name="name" required maxlength="120" value="${esc((a == null ? void 0 : a.name) || "")}">
    <label for="pr-sku">SKU</label><input id="pr-sku" name="sku" maxlength="40" value="${esc((a == null ? void 0 : a.sku) || "")}">
    <label for="pr-cat">Kategori</label><input id="pr-cat" name="category" maxlength="60" value="${esc((a == null ? void 0 : a.category) || "")}">
    <label for="pr-desc">Penerangan</label><textarea id="pr-desc" name="description" rows="2" maxlength="1000">${esc((a == null ? void 0 : a.description) || "")}</textarea>
    <label for="pr-price">Harga jualan (RM)</label><input id="pr-price" name="price" type="number" min="0" step="0.01" required value="${esc((a == null ? void 0 : a.price) ?? "")}">
    <label for="pr-cost">Kos seunit (RM)</label><input id="pr-cost" name="unit_cost" type="number" min="0" step="0.01" required value="${esc((a == null ? void 0 : a.unit_cost) ?? 0)}">
    <label for="pr-stock">Stok</label><input id="pr-stock" name="stock" type="number" min="0" step="1" required value="${esc((a == null ? void 0 : a.stock) ?? 0)}">
    <label for="pr-max">Had setiap pesanan</label><input id="pr-max" name="max_per_order" type="number" min="1" max="100" value="${esc((a == null ? void 0 : a.max_per_order) ?? 10)}">
    <label for="pr-img">Gambar (JPG/PNG/WebP, maks 5MB)</label><input id="pr-img" name="img" type="file" accept="image/jpeg,image/png,image/webp">
    ${a != null && a.image_path ? `<img class="thumb" src="${esc(publicUrl("kedai", a.image_path))}" alt="">` : ""}
    <label for="pr-sort">Susunan</label><input id="pr-sort" name="sort" type="number" value="${esc((a == null ? void 0 : a.sort) ?? 0)}">
    <label class="check"><input type="checkbox" name="active" ${a != null && a.active ? "checked" : ""}> Aktif dalam katalog</label>
    <button class="primary full" type="submit" style="margin-top:16px">Simpan</button></form>`,
  ).querySelector("#pr-form");
  t.onsubmit = async (e) => {
    e.preventDefault();
    const i = formData(t),
      o = t.querySelector("#pr-img").files[0];
    (await run(
      e.submitter,
      async () => {
        const d = {
          name: i.name,
          sku: i.sku || null,
          category: i.category || null,
          description: i.description || null,
          price: Number(i.price),
          unit_cost: Number(i.unit_cost),
          stock: Math.floor(Number(i.stock)),
          max_per_order: Math.floor(Number(i.max_per_order) || 10),
          sort: Number(i.sort) || 0,
          active: i.active,
        };
        if (o) {
          if (o.size > 5 * 1024 * 1024) throw new Error("Gambar melebihi 5MB.");
          const u = `produk/${crypto.randomUUID()}-${safeFileName(o.name)}`,
            c = await sb.storage.from("kedai").upload(u, o, {
              contentType: o.type,
            });
          if (c.error) throw new Error(c.error.message);
          d.image_path = u;
        }
        (a
          ? await unwrap(sb.from("products").update(d).eq("id", a.id))
          : await unwrap(sb.from("products").insert(d)),
          o &&
            a != null &&
            a.image_path &&
            (await sb.storage.from("kedai").remove([a.image_path])));
      },
      "Produk disimpan.",
    )) && (closeDialog(), refresh());
  };
}

export { adminShop, shopShell, openProductForm };

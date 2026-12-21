import { esc, safeFileName } from "../../lib/format.js";
import { publicUrl, sb, unwrap } from "../../lib/supabase.js";
import { formData } from "../../lib/ui.js";
import { adminHeading, refresh, run } from "./common.js";
import { loadSettings } from "../../session.js";
import { hasRole, state } from "../../state.js";

async function adminSettings(a, n, t) {
  var c,
    r,
    k,
    b,
    m,
    y,
    _,
    w,
    v,
    E,
    B,
    Z,
    Q,
    ia,
    sa,
    Ba,
    Ma,
    Na,
    Ka,
    Ia,
    La,
    Ea,
    Ra;
  if ((await loadSettings(), !t())) return;
  const e = state.settings,
    i = hasRole("superadmin", "ydp", "setiausaha"),
    o = hasRole("ydp", "bendahari"),
    l = hasRole("ydp", "bendahari", "kedai"),
    d = (G, O, ta, ca, $a = "text") =>
      `<label for="s-${G}-${O}">${esc(ta)}</label>${$a === "textarea" ? `<textarea id="s-${G}-${O}" name="${O}" rows="2">${esc(ca || "")}</textarea>` : `<input id="s-${G}-${O}" name="${O}" type="${$a}" value="${esc(ca || "")}">`}`,
    u = (G, O, ta) =>
      `<label class="check"><input type="checkbox" name="${G}" ${ta ? "checked" : ""}> ${esc(O)}</label>`;
  ((c = e.bayaran) != null && c.qr_path && publicUrl("awam", e.bayaran.qr_path),
    (a.innerHTML = `${adminHeading("Tetapan laman", "Maklumat yang dipaparkan kepada ibu bapa. Setiap perubahan direkod dalam log audit.")}
  <div class="toilet-grid">
  ${
    i
      ? `<article class="white-card"><h2>Umum</h2><form data-key="umum">
    ${d("umum", "hala_tuju", "Hala tuju", (r = e.umum) == null ? void 0 : r.hala_tuju, "textarea")}${d("umum", "mesyuarat_seterusnya", "Mesyuarat seterusnya (sisi menu)", (k = e.umum) == null ? void 0 : k.mesyuarat_seterusnya)}
    ${d("umum", "banner_tajuk", "Tajuk banner", (b = e.umum) == null ? void 0 : b.banner_tajuk)}${d("umum", "banner_teks", "Teks banner", (m = e.umum) == null ? void 0 : m.banner_teks, "textarea")}
    <button class="primary" type="submit">Simpan</button></form></article>
  <article class="white-card"><h2>MAT</h2><form data-key="mat">
    ${d("mat", "tajuk", "Tajuk", (y = e.mat) == null ? void 0 : y.tajuk)}${d("mat", "sasaran", "Sasaran (jika tarikh belum muktamad)", (_ = e.mat) == null ? void 0 : _.sasaran)}
    ${d("mat", "tarikh", "Tarikh muktamad", (w = e.mat) == null ? void 0 : w.tarikh, "date")}${d("mat", "masa", "Masa", (v = e.mat) == null ? void 0 : v.masa)}${d("mat", "lokasi", "Lokasi", (E = e.mat) == null ? void 0 : E.lokasi)}
    ${d("mat", "perasmi", "Perasmi", (B = e.mat) == null ? void 0 : B.perasmi)}${d("mat", "perasmi_status", "Status perasmi", (Z = e.mat) == null ? void 0 : Z.perasmi_status)}${d("mat", "nota", "Nota", (Q = e.mat) == null ? void 0 : Q.nota, "textarea")}
    <button class="primary" type="submit">Simpan</button></form></article>
  <article class="white-card"><h2>Aduan</h2><form data-key="aduan">${u("dibuka", "Saluran aduan dibuka", ((ia = e.aduan) == null ? void 0 : ia.dibuka) !== !1)}
    ${d("aduan", "kecemasan", "Mesej kecemasan", (sa = e.aduan) == null ? void 0 : sa.kecemasan, "textarea")}<button class="primary" type="submit">Simpan</button></form></article>`
      : ""
  }
  ${
    o
      ? `<article class="white-card"><h2>Saluran bayaran rasmi</h2><form data-key="bayaran">
    ${u("disahkan", "Saluran telah disahkan — papar kepada umum", (Ba = e.bayaran) == null ? void 0 : Ba.disahkan)}
    ${d("bayaran", "nama_akaun", "Nama akaun (mesti nama PIBG)", (Ma = e.bayaran) == null ? void 0 : Ma.nama_akaun)}${d("bayaran", "bank", "Bank", (Na = e.bayaran) == null ? void 0 : Na.bank)}${d("bayaran", "no_akaun", "No. akaun", (Ka = e.bayaran) == null ? void 0 : Ka.no_akaun)}
    ${d("bayaran", "nota", "Nota", (Ia = e.bayaran) == null ? void 0 : Ia.nota, "textarea")}
    <label for="s-qr">QR rasmi (PNG/JPG)</label><input id="s-qr" name="qr" type="file" accept="image/png,image/jpeg,image/webp">
    <button class="primary" type="submit">Simpan</button></form></article>`
      : ""
  }
  ${
    l
      ? `<article class="white-card"><h2>Kedai PIBG</h2><form data-key="kedai">${u("dibuka", "Kedai dibuka kepada umum (selepas kelulusan AJK)", (La = e.kedai) == null ? void 0 : La.dibuka)}
    ${d("kedai", "nota", "Nota semasa ditutup", (Ea = e.kedai) == null ? void 0 : Ea.nota, "textarea")}${d("kedai", "cara_ambil", "Cara terima barang", (Ra = e.kedai) == null ? void 0 : Ra.cara_ambil, "textarea")}
    <button class="primary" type="submit">Simpan</button></form></article>`
      : ""
  }
  </div>`),
    a.querySelectorAll("form[data-key]").forEach((G) => {
      G.onsubmit = async (O) => {
        O.preventDefault();
        const ta = G.dataset.key,
          ca = formData(G);
        (await run(
          O.submitter,
          async () => {
            var Ua;
            const va = {
              ...(e[ta] || {}),
            };
            for (const [ra, da] of Object.entries(ca))
              ra !== "qr" && (va[ra] = da === "" ? null : da);
            const pa =
              (Ua = G.querySelector("input[type=file]")) == null
                ? void 0
                : Ua.files[0];
            if (pa) {
              const ra = `qr/${crypto.randomUUID()}-${safeFileName(pa.name)}`,
                da = await sb.storage.from("awam").upload(ra, pa, {
                  contentType: pa.type,
                });
              if (da.error) throw new Error(da.error.message);
              va.qr_path = ra;
            }
            (await unwrap(
              sb
                .from("settings")
                .update({
                  value: va,
                })
                .eq("key", ta),
            ),
              await loadSettings());
          },
          "Tetapan disimpan.",
        )) && refresh();
      };
    }));
}

export { adminSettings };

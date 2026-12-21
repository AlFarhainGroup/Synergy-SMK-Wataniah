import { esc, todayMYT } from "../../lib/format.js";
import { pageHeading } from "./shared.js";
import { state } from "../../state.js";

async function viewRoadmap(a) {
  var i;
  const n =
      ((i = state.settings.umum) == null ? void 0 : i.hala_tuju) ||
      "Sekolah selamat, fasiliti bermaruah, akademik cemerlang dan komuniti yang memiliki sekolah.",
    t = [
      [
        "2026",
        "Keselamatan & infrastruktur asas",
        "Keperluan asas dan persekitaran sekolah yang selamat.",
      ],
      [
        "2027",
        "Infrastruktur kecemerlangan akademik",
        "Fasiliti yang menyokong pembelajaran dan pencapaian murid.",
      ],
      [
        "2028",
        "Digital, STEM & AI",
        "Kemudahan dan kemahiran untuk pendidikan masa hadapan.",
      ],
      [
        "2029",
        "Kepimpinan, alumni & biasiswa",
        "Penglibatan alumni dan sokongan untuk potensi murid.",
      ],
      [
        "2030",
        "Dana kelestarian",
        "Asas pembiayaan berterusan untuk keperluan sekolah.",
      ],
    ],
    e = todayMYT().slice(0, 4);
  a.innerHTML = `${pageHeading("HALA TUJU LIMA TAHUN", "SMKAW 2030", "Rangka perancangan PIBG untuk pembangunan sekolah secara berperingkat.")}
  <div class="vision"><span>VISI BERSAMA</span><h2>“${esc(n)}”</h2></div>
  <div class="timeline">${t.map(([o, l, d]) => `<article><span class="year">${o}</span><div><h2>${l}</h2><p>${d}</p>${o === e ? '<span class="tag">Fokus semasa</span>' : ""}</div></article>`).join("")}</div>
  <p class="fine">Tema setiap tahun ialah hala tuju strategik, bukan sekatan; projek boleh berjalan merentas tahun.</p>`;
}

export { viewRoadmap };

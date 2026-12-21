import { esc, fmtDate } from "../../lib/format.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { tag } from "../../lib/ui.js";
import { checklistHtml, pageHeading } from "./shared.js";
import { state } from "../../state.js";

async function viewMat(a, n, t) {
  var l;
  const e = await unwrap(
    sb.from("tasks").select("*").eq("module", "mat").order("sort"),
  );
  if (!t()) return;
  const i = state.settings.mat || {},
    o = i.tarikh
      ? `${fmtDate(i.tarikh)}${i.masa ? ", " + i.masa : ""}`
      : i.sasaran || "Belum ditetapkan";
  a.innerHTML = `${pageHeading("PERSEDIAAN · MESYUARAT AGUNG TAHUNAN PIBG", i.tajuk || "MAT PIBG", ((l = state.settings.umum) == null ? void 0 : l.mesyuarat_seterusnya) || "")}
  <div class="overview mat-overview"><article class="status-card"><span class="eyebrow">${i.tarikh ? "TARIKH" : "SASARAN TARIKH"}</span><h2>${esc(o)}</h2>
    <p>${esc(i.lokasi ? "Lokasi: " + i.lokasi : i.nota || "")}</p></article>
    <article class="status-card"><span class="eyebrow">PERASMI</span><h2>${esc(i.perasmi || "Belum ditetapkan")}</h2><p>${esc(i.perasmi_status || "")}</p></article></div>
  <div class="section-heading"><div><h2>Senarai persediaan</h2><p>PIC dan status dikemas kini oleh Setiausaha.</p></div></div>
  ${checklistHtml(e)}`;
}

async function viewPengesahan(a, n, t) {
  const e = await unwrap(
    sb.from("tasks").select("*").eq("module", "pengesahan").order("sort"),
  );
  if (!t()) return;
  const i = e.every((o) => o.status === "selesai");
  a.innerHTML = `${pageHeading("PENGESAHAN DATA", "Semakan pentadbir", "Dokumen dan data yang perlu disahkan supaya paparan kewangan lengkap.", tag(i ? "Lengkap" : "Belum lengkap", i ? "ok" : ""))}
  ${checklistHtml(e)}
  <div class="note"><strong>Senarai keperluan, bukan rekod tugasan rasmi.</strong><p>Status ini menunjukkan maklumat yang telah atau belum diterima.</p></div>`;
}

export { viewMat, viewPengesahan };

import { esc, fmtDate, pct, rm, rm2, rmOrNone } from "../../lib/format.js";
import { LABELS } from "../../lib/labels.js";
import { sb, unwrap } from "../../lib/supabase.js";
import { statusTag, tag } from "../../lib/ui.js";
import {
  docListHtml,
  pageHeading,
  projectCard,
  txnTableHtml,
} from "./shared.js";

async function viewTandas(a, n, t) {
  const e = await unwrap(
    sb
      .from("public_project_summary")
      .select("slug")
      .eq("is_featured", !0)
      .order("sort")
      .limit(1),
  );
  if (t()) {
    if (!e.length) {
      location.replace("#projek");
      return;
    }
    return renderProjectDetail(a, e[0].slug, t);
  }
}

async function viewProjek(a, n, t) {
  if (n[0]) return renderProjectDetail(a, n[0], t);
  const e = await unwrap(
    sb.from("public_project_summary").select("*").order("sort"),
  );
  t() &&
    (a.innerHTML = `${pageHeading("SMKAW 2030", "Projek sekolah", "Portfolio pembangunan dan dana PIBG.")}
  <div class="projects-grid four-projects">${e.map(projectCard).join("")}</div>
  <div class="note"><strong>Utamakan impak kepada pelajar.</strong><p>Projek tandas, laluan selamat dan air minuman didahulukan. Kemajuan fizikal, kos dan kelulusan dipaparkan selepas disahkan.</p></div>`);
}

async function renderProjectDetail(a, n, t) {
  const e = await unwrap(
    sb.from("public_project_summary").select("*").eq("slug", n).maybeSingle(),
  );
  if (!e) {
    a.innerHTML =
      '<div class="note bad"><strong>Projek tidak dijumpai.</strong></div>';
    return;
  }
  const [i, o, l, d, mats] = await Promise.all([
      unwrap(
        sb
          .from("public_phase_summary")
          .select("*")
          .eq("project_id", e.id)
          .order("phase_no"),
      ),
      unwrap(
        sb
          .from("tasks")
          .select("*")
          .eq("project_id", e.id)
          .eq("module", "projek")
          .order("sort"),
      ),
      unwrap(
        sb
          .from("public_documents")
          .select("*")
          .eq("project_id", e.id)
          .order("published_at", {
            ascending: !1,
          }),
      ),
      unwrap(
        sb
          .from("public_transactions")
          .select("*")
          .eq("project_id", e.id)
          .order("txn_date", {
            ascending: !1,
          })
          .limit(100),
      ),
      unwrap(
        sb.from("public_project_materials").select("*").eq("project_id", e.id).order("sort"),
      ).catch(() => []),
    ]),
    u = await docListHtml(l);
  if (!t()) return;
  const c = Array.isArray(e.scope) ? e.scope : [];
  a.innerHTML = `
  ${pageHeading([LABELS.pillar[e.pillar], e.priority_label].filter(Boolean).join(" · ").toUpperCase(), e.name, "PIBG SMKA Wataniah, Machang", `<div class="actions"><button class="pay-btn" type="button" data-pay="${esc(e.slug)}" data-name="${esc(e.name)}">Derma kepada projek ini</button></div>`)}
  <div class="toilet-hero"><div class="hero-copy"><span class="hero-label">KEMAS KINI · ${esc(fmtDate(e.updated_at).toUpperCase())}</span>
    <h2>${esc(e.summary || e.name)}</h2><p>${esc(e.description || "")}</p>
    <div class="hero-number"><strong>${e.is_fund ? rm(e.kutipan) : rm(e.budget)}</strong><span>${esc(e.is_fund ? "Jumlah kutipan disahkan" : e.budget_label || "Anggaran")}<br>${e.budget_status === "diluluskan" ? "Bajet diluluskan AJK" : "Belum diluluskan sebagai bajet rasmi"}</span></div></div>
    <div class="hero-summary"><div><span>Status projek</span><strong>${esc(e.status_text || "Belum dikemas kini")}</strong></div>
      <div><span>PIC</span><strong>${esc(e.pic_text || "Menunggu pengesahan")}</strong></div>
      <div><span>Kutipan disahkan</span><strong>${rm(e.kutipan)}</strong></div>
      <div><span>Baki tersedia</span><strong>${rm(e.baki)}</strong></div></div></div>
  ${projectDetailsHtml(e, mats)}
  ${
    i.length
      ? `<div class="section-heading"><div><h2>Pipeline ${i.length} fasa</h2><p>Bajet, kemajuan dan kewangan setiap fasa. Kemajuan yang belum disahkan ditanda dengan jelas.</p></div></div>
  <div class="phase-grid">${i
    .map(
      (
        r,
      ) => `<article class="phase-card ${["dilaporkan_siap", "disahkan_siap"].includes(r.status) ? "phase-complete" : ""}">
    <div class="card-top"><span class="phase-title">${esc(r.name || "Fasa " + r.phase_no)}</span>${statusTag("phase_status", r.status)}</div>
    <strong>${rm(r.budget)}</strong><p>${esc(r.description || "")}</p>
    ${r.progress_pct != null ? `<div class="budget-bar"><i style="width:${r.progress_pct}%"></i></div><p class="fine" style="margin:6px 0 0">Kemajuan fizikal ${r.progress_pct}% · ${r.progress_verified ? "disahkan" : "belum disahkan"}</p>` : ""}
    <dl><div><dt>Kutipan disahkan</dt><dd>${rmOrNone(r.kutipan)}</dd></div><div><dt>Perbelanjaan</dt><dd>${rmOrNone(r.perbelanjaan)}</dd></div>
    <div><dt>Komitmen</dt><dd>${rm(r.komitmen)}</dd></div><div><dt>Baki</dt><dd>${rm(r.baki)}</dd></div>
    ${r.start_date ? `<div><dt>Mula</dt><dd>${fmtDate(r.start_date)}${r.duration_days ? " · " + r.duration_days + " hari" : ""}</dd></div>` : ""}
    ${r.manpower ? `<div><dt>Tenaga kerja</dt><dd>${esc(r.manpower)}</dd></div>` : ""}
    ${r.pic_text ? `<div><dt>PIC</dt><dd>${esc(r.pic_text)}</dd></div>` : ""}${r.target_date ? `<div><dt>Sasaran</dt><dd>${fmtDate(r.target_date)}</dd></div>` : ""}</dl></article>`,
    )
    .join("")}</div>`
      : ""
  }
  <div class="section-heading"><div><h2>Ketelusan kewangan</h2><p>Hanya rekod yang diluluskan oleh dua pegawai berasingan dikira.</p></div><button class="secondary" data-go="ketelusan">Lihat kaedah audit</button></div>
  <div class="metrics-grid"><div class="metric"><span>${e.is_fund ? "Jenis dana" : "Sasaran"}</span><b>${e.is_fund ? "Dana terbuka" : rm(e.budget)}</b></div><div class="metric"><span>Kutipan disahkan</span><b>${rm(e.kutipan)}</b></div>
    <div class="metric"><span>Perbelanjaan sebenar</span><b>${rm(e.perbelanjaan)}</b></div><div class="metric"><span>Baki tersedia</span><b>${rm(e.baki)}</b></div></div>
  ${e.is_fund ? "" : `<div class="sim-progress"><progress max="100" value="${pct(e.kutipan, e.budget).toFixed(1)}"></progress><p>${pct(e.kutipan, e.budget).toFixed(1)}% dana terkumpul · Baki sasaran ${rm(Math.max(0, e.budget - e.kutipan))}</p></div>`}
  <div class="derma-cta"><div><strong>Bantu projek ini</strong><p>${e.is_fund || e.budget - e.kutipan <= 0 ? "Setiap sumbangan direkod dan dipaparkan selepas disahkan oleh dua pegawai." : `Masih diperlukan ${rm(Math.max(0, e.budget - e.kutipan))}. Setiap sumbangan direkod dan dipaparkan selepas disahkan.`}</p></div>
  <button class="pay-btn" type="button" data-pay="${esc(e.slug)}" data-name="${esc(e.name)}">Derma</button></div>
  ${
    c.length
      ? `<div class="toilet-grid"><article class="white-card"><h2>Skop & hasil disasarkan</h2><div class="scope-list">${c.map((r, k) => `<div><span class="scope-symbol">${String(k + 1).padStart(2, "0")}</span><div><h3>${esc(r.title)}</h3><p>${esc(r.text)}</p></div></div>`).join("")}</div></article>
  <article class="white-card"><h2>Dokumen & bukti</h2><p class="fine top-gap">Sebut harga, invois, resit, minit dan gambar yang telah diterbitkan.</p>${u}</article></div>`
      : `<div class="white-card" style="margin:22px 0"><h2>Dokumen & bukti</h2>${u}</div>`
  }
  ${
    o.length
      ? `<div class="section-heading"><div><h2>Tindakan projek</h2><p>Status tindakan semasa.</p></div></div>
  <div class="milestones">${o
    .map(
      (
        r,
      ) => `<article><span class="phase">${esc(LABELS.task_status[r.status])}</span><h3>${esc(r.title)}</h3><p>${esc(r.description || "")}</p>
  ${r.pic_text ? `<p class="fine" style="margin:0">PIC: ${esc(r.pic_text)}</p>` : ""}${tag(r.status_label || LABELS.task_status[r.status], r.status === "selesai" ? "ok" : "")}</article>`,
    )
    .join("")}</div>`
      : ""
  }
  <div class="section-heading"><div><h2>Rekod transaksi diluluskan</h2><p>Tiada data peribadi penderma dipaparkan.</p></div></div>
  ${txnTableHtml(d)}
  <div class="note"><strong>Elakkan projek terbengkalai</strong><p>Rekod mingguan: status, tindakan, PIC, tarikh sasaran dan bukti. Skop baharu tidak dibuka sebelum skop semasa dan sumber dana diperjelas.</p></div>`;
}

/** PRD PRJ-02: specifications, manpower, duration and materials. */
function projectDetailsHtml(e, mats) {
  const end = e.start_date && e.duration_days
    ? new Date(new Date(e.start_date + "T00:00:00+08:00").getTime() + e.duration_days * 864e5).toISOString().slice(0, 10)
    : null;
  const facts = [
    e.category && ["Jenis projek", LABELS.project_category[e.category] || e.category],
    e.start_date && ["Tarikh mula", fmtDate(e.start_date)],
    e.duration_days && ["Tempoh dirancang", e.duration_days + " hari" + (end ? " (siap " + fmtDate(end) + ")" : "")],
    e.manpower && ["Tenaga kerja", e.manpower],
  ].filter(Boolean);
  if (!facts.length && !e.specifications && !mats.length) return "";
  const total = mats.reduce((t, m) => t + Number(m.estimated_cost || 0), 0);
  return `<div class="section-heading"><div><h2>Butiran projek</h2><p>Spesifikasi, bahan, tenaga kerja dan tempoh.</p></div></div>
  <div class="toilet-grid">
    <article class="white-card"><h3>Ringkasan pelaksanaan</h3>
      <ul class="detail-list">${facts.map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join("")}</ul>
      ${e.specifications ? `<h3 style="margin-top:16px">Spesifikasi</h3><p>${esc(e.specifications)}</p>` : ""}</article>
    ${mats.length ? `<article class="white-card"><h3>Senarai bahan (anggaran)</h3><div class="table-scroll"><table>
      <thead><tr><th>Bahan</th><th class="right">Kuantiti</th><th class="right">Anggaran kos</th></tr></thead><tbody>
      ${mats.map((m) => `<tr><td>${esc(m.item)}</td><td class="right">${m.quantity != null ? esc(m.quantity) + " " + esc(m.unit || "") : "—"}</td><td class="right">${m.estimated_cost != null ? rm2(m.estimated_cost) : "—"}</td></tr>`).join("")}
      </tbody><tfoot><tr><th>Jumlah</th><th></th><th class="right">${rm2(total)}</th></tr></tfoot></table></div></article>` : ""}
  </div>`;
}

export { viewTandas, viewProjek, renderProjectDetail };

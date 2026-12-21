// Demo-mode support for the PRD v2 features (announcements, tenders, project
// materials, aduan reporter group / outcome and public aduan statistics).
// Mirrors supabase/migrations/20261221000700_prd_v2_additions.sql.
import { db, DEMO_USER_ID } from "./data.js";
import { DemoQuery, demoViews, rpcHandlers } from "./client.js";

const iso = (d) => d.toISOString();
const daysFromNow = (n) => iso(new Date(Date.now() + n * 864e5));
// A Malaysia-time clock time on a day relative to today, e.g. atMYT(0, 21) = 9 pm tonight.
const atMYT = (days, hour) => {
  const d = new Date(Date.now() + days * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
  return iso(new Date(`${d}T${String(hour).padStart(2, "0")}:00:00+08:00`));
};
const tandas = db.projects.find((p) => p.slug === "tandas");

// ---- sample data ---------------------------------------------------------------
db.announcements = [
  {
    id: crypto.randomUUID(),
    title: "Mesyuarat AJK PIBG Disember",
    category: "mesyuarat",
    summary: "Perbincangan persediaan MAT 2027 dan kemajuan projek tandas Fasa 1.",
    body: "Semua AJK dijemput hadir. Agenda: pengesahan tarikh MAT 2027, laporan kewangan suku tahun dan status projek tandas.",
    status: "diterbitkan",
    publish_at: daysFromNow(-2),
    pinned_until: daysFromNow(5),
    event_start: atMYT(0, 21),
    event_end: null,
    venue: "Bilik Mesyuarat SMKA Wataniah",
    image_path: null,
    attachment_path: null,
    created_by: DEMO_USER_ID,
    created_at: daysFromNow(-2),
    updated_at: daysFromNow(-2),
  },
  {
    id: crypto.randomUUID(),
    title: "Program Gotong-royong Perdana",
    category: "program",
    summary: "Ibu bapa dan murid dijemput bergotong-royong membersihkan kawasan sekolah.",
    body: "Sarapan disediakan. Sila bawa sarung tangan sendiri.",
    status: "diterbitkan",
    publish_at: daysFromNow(-1),
    pinned_until: null,
    event_start: atMYT(12, 8),
    event_end: atMYT(12, 11),
    venue: "Dataran SMKA Wataniah",
    image_path: null,
    attachment_path: null,
    created_by: DEMO_USER_ID,
    created_at: daysFromNow(-1),
    updated_at: daysFromNow(-1),
  },
  {
    id: crypto.randomUUID(),
    title: "Draf: Kempen sumbangan Fasa 2",
    category: "sumbangan",
    summary: "Belum diterbitkan.",
    body: "",
    status: "draf",
    publish_at: null,
    pinned_until: null,
    event_start: null,
    event_end: null,
    venue: null,
    image_path: null,
    attachment_path: null,
    created_by: DEMO_USER_ID,
    created_at: daysFromNow(0),
    updated_at: daysFromNow(0),
  },
];

db.tenders = [
  {
    id: crypto.randomUUID(),
    ref_no: "SH-2026-001",
    project_id: tandas?.id || null,
    phase_id: null,
    title: "Sebut harga kerja paip dan mozek tandas Fasa 2",
    scope: "Penggantian paip, saliran dan mozek anti-gelincir bagi tandas murid blok A.",
    how_to_submit: "Serahkan sebut harga bersampul di pejabat PIBG sebelum tarikh tutup.",
    contact: "Setiausaha PIBG",
    document_path: null,
    closing_at: atMYT(14, 12),
    status: "dibuka",
    quotes_received: null,
    awarded_vendor: null,
    awarded_amount: null,
    award_date: null,
    award_reason: null,
    result_published: false,
    created_by: DEMO_USER_ID,
    created_at: daysFromNow(-3),
    updated_at: daysFromNow(-3),
  },
];
db.tender_declarations = [];

db.project_materials = tandas
  ? [
      { id: crypto.randomUUID(), project_id: tandas.id, phase_id: null, item: "Mozek anti-gelincir", quantity: 60, unit: "m²", estimated_cost: 3600, sort: 1 },
      { id: crypto.randomUUID(), project_id: tandas.id, phase_id: null, item: "Paip PVC dan sambungan", quantity: 1, unit: "set", estimated_cost: 1800, sort: 2 },
      { id: crypto.randomUUID(), project_id: tandas.id, phase_id: null, item: "Pintu dan kunci bilik air", quantity: 8, unit: "unit", estimated_cost: 2400, sort: 3 },
    ]
  : [];
if (tandas) {
  Object.assign(tandas, {
    category: "fasiliti",
    specifications: "Permukaan anti-gelincir, pengudaraan dan pencahayaan mengikut garis panduan fasiliti sekolah.",
    manpower: "Kontraktor tempatan + sukarelawan ibu bapa untuk kerja ringan",
    start_date: "2026-11-01",
    duration_days: 120,
  });
}

// Existing sample complaints get a reporter group.
for (const c of db.complaints) c.reporter_group ??= "ibu_bapa";

// ---- query helpers the new screens use ------------------------------------------
DemoQuery.prototype.gte = function (col, v) {
  this.f.push((r) => r[col] != null && String(r[col]) >= String(v));
  return this;
};
DemoQuery.prototype.lte = function (col, v) {
  this.f.push((r) => r[col] != null && String(r[col]) <= String(v));
  return this;
};
DemoQuery.prototype.in = function (col, values) {
  const set = new Set(values.map(String));
  this.f.push((r) => set.has(String(r[col])));
  return this;
};

// ---- public views -----------------------------------------------------------------
const monthOf = (ts) => String(ts).slice(0, 7) + "-01";
const now = () => new Date().toISOString();

demoViews.public_announcements = () =>
  db.announcements
    .filter((a) => a.status === "diterbitkan" && (!a.publish_at || a.publish_at <= now()))
    .map((a) => ({
      id: a.id, title: a.title, category: a.category, summary: a.summary, body: a.body,
      image_path: a.image_path, attachment_path: a.attachment_path,
      event_start: a.event_start, event_end: a.event_end, venue: a.venue,
      published_at: a.publish_at || a.created_at,
      pinned: !!a.pinned_until && a.pinned_until > now(),
    }));

demoViews.public_tenders = () =>
  db.tenders
    .filter((t) => t.status !== "draf")
    .map((t) => ({
      id: t.id, ref_no: t.ref_no, project_id: t.project_id,
      project_name: db.projects.find((p) => p.id === t.project_id)?.name || null,
      title: t.title, scope: t.scope, how_to_submit: t.how_to_submit, contact: t.contact,
      document_path: t.document_path, closing_at: t.closing_at,
      status: t.status === "dibuka" && t.closing_at < now() ? "ditutup" : t.status,
      quotes_received: t.result_published ? t.quotes_received : null,
      awarded_vendor: t.result_published ? t.awarded_vendor : null,
      awarded_amount: t.result_published ? t.awarded_amount : null,
      award_date: t.result_published ? t.award_date : null,
      award_reason: t.result_published ? t.award_reason : null,
    }));

demoViews.public_project_materials = () =>
  db.project_materials.filter((m) => db.projects.some((p) => p.id === m.project_id && p.is_public));

demoViews.public_complaint_stats = () => {
  const g = {};
  for (const c of db.complaints) {
    const k = [monthOf(c.created_at), c.priority || "belum_disaring", c.status].join("|");
    g[k] ??= { bulan: monthOf(c.created_at), priority: c.priority || "belum_disaring", status: c.status, bil: 0, bil_dalam_tempoh: 0 };
    g[k].bil++;
    if (c.due_at && ["selesai", "ditutup"].includes(c.status) && c.updated_at <= c.due_at) g[k].bil_dalam_tempoh++;
  }
  return Object.values(g);
};

demoViews.public_complaint_categories = () => {
  const g = {};
  for (const c of db.complaints) {
    const k = monthOf(c.created_at) + "|" + c.category;
    g[k] ??= { bulan: monthOf(c.created_at), category: c.category, bil: 0 };
    g[k].bil++;
  }
  return Object.values(g).filter((r) => r.bil >= 3);
};

// ---- RPC changes --------------------------------------------------------------------
const submitComplaint = rpcHandlers.submit_complaint;
rpcHandlers.submit_complaint = (args) => {
  const res = submitComplaint(args);
  const c = db.complaints.find((x) => x.ref_code === res.ref);
  if (c) c.reporter_group = args.p_reporter_group || args.p_relationship || null;
  return res;
};


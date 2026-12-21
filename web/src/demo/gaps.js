// Demo-mode support for the remaining PRD v2 rules.
// Mirrors supabase/migrations/20261221001000_prd_v2_gaps.sql.
import { db, DEMO_USER_ID } from "./data.js";
import { demoViews, num, rpcHandlers } from "./client.js";

rpcHandlers.view_complaint_contact = ({ p_complaint_id }) => {
  const c = db.complaint_contacts.find((x) => x.complaint_id === p_complaint_id);
  (db.audit_log ||= []).push({
    id: Date.now(), table_name: "complaint_contacts", record_id: p_complaint_id, action: "VIEW",
    actor: DEMO_USER_ID, at: new Date().toISOString(), old_data: null, new_data: { ada_identiti: !!c },
  });
  return c ? { name: c.name, phone: c.phone, email: c.email, relationship: c.relationship } : null;
};

// DSH-05: approved collections vs. spending per month and project, last 12 months.
demoViews.public_monthly_summary = () => {
  const start = new Date();
  start.setUTCMonth(start.getUTCMonth() - 11, 1);
  const from = start.toISOString().slice(0, 7) + "-01";
  const g = {};
  for (const t of db.transactions) {
    const p = db.projects.find((x) => x.id === t.project_id);
    if (t.status !== "diluluskan" || !p?.is_public || String(t.txn_date) < from) continue;
    const k = String(t.txn_date).slice(0, 7) + "|" + p.slug;
    g[k] ??= { bulan: String(t.txn_date).slice(0, 7) + "-01", project_slug: p.slug, kutipan: 0, perbelanjaan: 0 };
    if (t.txn_type === "kutipan") g[k].kutipan += num(t.amount);
    if (["perbelanjaan", "bayar_komitmen"].includes(t.txn_type)) g[k].perbelanjaan += num(t.amount);
  }
  return Object.values(g);
};

// Demo-mode support for WhatsApp aduan alerts.
// Mirrors supabase/migrations/20261221000900_aduan_alerts.sql (nothing is sent in the preview).
import { db, DEMO_USER_ID } from "./data.js";
import { fail, rpcHandlers } from "./client.js";

db.admin_alert_prefs = [
  { user_id: "00000000-0000-0000-0000-000000000006", whatsapp_phone: "60123456789", enabled: true, consent_at: "2026-12-20T09:00:00+08:00" },
];

const seed = db.complaints[0];
db.complaint_alerts = seed
  ? [
      { id: crypto.randomUUID(), complaint_id: seed.id, kind: "segera", status: "dihantar", recipients: 2, sent: 2, attempts: 1, error: null, created_at: seed.created_at },
      { id: crypto.randomUUID(), complaint_id: seed.id, kind: "merah", status: "dihantar", recipients: 1, sent: 1, attempts: 1, error: null, created_at: seed.screened_at || seed.created_at },
    ]
  : [];

const mine = () => db.admin_alert_prefs.find((p) => p.user_id === DEMO_USER_ID);

rpcHandlers.my_alert_prefs = () => {
  const p = mine();
  return p ? { whatsapp_phone: p.whatsapp_phone, enabled: p.enabled, consent_at: p.consent_at } : null;
};

rpcHandlers.set_my_whatsapp = ({ p_phone, p_enabled }) => {
  let phone = String(p_phone || "").replace(/[\s\-+().]/g, "");
  if (!phone) phone = null;
  else {
    if (phone.startsWith("0")) phone = "6" + phone;
    if (!/^[1-9]\d{9,14}$/.test(phone) || (phone.startsWith("60") && !/^601\d{8,9}$/.test(phone)))
      fail("Nombor WhatsApp tidak sah. Contoh: 012-345 6789");
  }
  if (p_enabled && !phone) fail("Masukkan nombor WhatsApp untuk menerima makluman.");
  let p = mine();
  if (!p) db.admin_alert_prefs.push((p = { user_id: DEMO_USER_ID, enabled: false, consent_at: null }));
  if (p_enabled && !p.enabled) p.consent_at = new Date().toISOString();
  if (!p_enabled) p.consent_at = null;
  Object.assign(p, { whatsapp_phone: phone, enabled: !!p_enabled });
  return rpcHandlers.my_alert_prefs();
};

rpcHandlers.admin_alert_optins = () =>
  db.admin_alert_prefs.map((p) => ({
    user_id: p.user_id,
    enabled: p.enabled,
    phone_hint: p.whatsapp_phone ? p.whatsapp_phone.slice(0, 2) + "•••••" + p.whatsapp_phone.slice(-3) : null,
  }));


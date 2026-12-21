// SINERGY PIBG - database rule tests.
// Runs every migration and the seed in PGlite (Postgres compiled to WebAssembly)
// with a small stand-in for Supabase auth and storage, then checks the rules in PRD v2.
// Run from the supabase/tests folder:  npm install  then  npm test

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
// Project root (two folders up from this file).
const ROOT = process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const db = new PGlite({ extensions: { pgcrypto } });

// --- Supabase shim: roles, auth, storage, default grants -----------------
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema extensions;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid, status text);
grant usage on schema auth to anon, authenticated;
grant execute on function auth.jwt() to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
grant usage on schema public, storage to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated;
-- Like current Supabase projects with automatic table exposure turned off: no table
-- privileges for API roles unless a migration grants them (the live project works this way).
alter default privileges in schema public grant execute on functions to anon, authenticated;
`);

const migDir = path.join(ROOT, 'supabase', 'migrations');
for (const f of fs.readdirSync(migDir).sort()) {
  try { await db.exec(fs.readFileSync(path.join(migDir, f), 'utf8')); }
  catch (e) { console.error('MIGRATION FAILED', f, e.message); process.exit(1); }
  console.log('applied', f);
}
await db.exec(fs.readFileSync(path.join(ROOT, 'supabase', 'seed.sql'), 'utf8'));
console.log('applied seed.sql');

// --- users -----------------------------------------------------------------
const users = {};
for (const [k, roles] of Object.entries({
  sup: ['superadmin'], ydp: ['ydp'], bend: ['bendahari'], set: ['setiausaha'], pic: ['pic'],
  peng: ['pengetua'], saring: ['aduan_penyaring'], iden: ['aduan_penyaring', 'aduan_identiti'], kedai: ['kedai'],
})) {
  const id = (await db.query(`insert into auth.users (email) values ($1) returning id`, [k + '@test.my'])).rows[0].id;
  await db.query(`insert into public.admin_users (user_id, full_name, email, roles) values ($1,$2,$3,$4)`,
    [id, 'User ' + k, k + '@test.my', roles]);
  users[k] = id;
}

let AAL = 'aal1'; // login level of the simulated session (aal2 = passed the authenticator code)
async function as(who, sql, params = []) {
  await db.exec(who === 'anon' || who === 'service' ? `set role ${who === 'anon' ? 'anon' : 'service_role'}; select set_config('request.jwt.claim.sub', '', false); select set_config('request.jwt.claims', '', false);`
    : `set role authenticated; select set_config('request.jwt.claim.sub', '${users[who]}', false); select set_config('request.jwt.claims', '{"aal":"${AAL}"}', false);`);
  try { return (await db.query(sql, params)).rows; }
  finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); select set_config('request.jwt.claims', '', false);`); }
}
let pass = 0, fail = 0;
async function ok(name, fn) {
  try { const r = await fn(); if (r === false) throw new Error('assertion false'); pass++; console.log('  ok  ', name); }
  catch (e) { fail++; console.log('  FAIL', name, '->', e.message); }
}
async function rejects(name, fn, match) {
  try { await fn(); fail++; console.log('  FAIL', name, '-> expected an error'); }
  catch (e) {
    if (match && !String(e.message).match(match)) { fail++; console.log('  FAIL', name, '-> wrong error:', e.message); }
    else { pass++; console.log('  ok  ', name, `(${e.message.slice(0, 70)})`); }
  }
}
const eq = (a, b) => { if (String(a) !== String(b)) throw new Error(`expected ${b}, got ${a}`); };
const proj = async (slug) => (await db.query(`select id from public.projects where slug=$1`, [slug])).rows[0].id;
const TANDAS = await proj('tandas');

console.log('\n# Public access');
await ok('anon sees 5 public projects', async () => eq((await as('anon', `select * from public_project_summary`)).length, 5));
await ok('anon reads public settings', async () => eq((await as('anon', `select key from settings`)).length, 5));
await ok('payment details start unverified', async () =>
  eq((await as('anon', `select value->>'disahkan' d from settings where key='bayaran'`))[0].d, 'false'));
await rejects('anon cannot read transactions table', () => as('anon', `select * from transactions`), /permission denied/);
await rejects('anon cannot read complaints table', () => as('anon', `select * from complaints`), /permission denied/);
await rejects('anon cannot call review_transaction', () => as('anon', `select review_transaction(gen_random_uuid(), true, null)`), /permission denied/);
await ok('anon reads public tasks', async () => (await as('anon', `select * from tasks`)).length > 0);

console.log('\n# Transactions and two-person approval');
let t1;
await ok('PIC records a collection (ref no. generated, creator forced)', async () => {
  const r = await as('pic', `insert into transactions (project_id, txn_type, source_category, amount, txn_date, status, created_by, ref_no)
    values ($1,'kutipan','derma',1000,'2026-12-20','menunggu',$2,'FAKE-1') returning id, ref_no, created_by`, [TANDAS, users.ydp]);
  t1 = r[0]; if (!/^TX-\d{4}-000\d+$/.test(t1.ref_no)) throw new Error('ref ' + t1.ref_no); eq(t1.created_by, users.pic);
});
await rejects('PIC cannot approve', () => as('pic', `select review_transaction($1, true, null)`, [t1.id]), /YDP atau Bendahari/);
await ok('Bendahari approves PIC record', () => as('bend', `select review_transaction($1, true, null)`, [t1.id]));
await ok('public summary shows RM1000 collected', async () =>
  eq(Number((await as('anon', `select kutipan from public_project_summary where slug='tandas'`))[0].kutipan), 1000));
await rejects('approved record cannot be edited', () => as('pic', `update transactions set amount = 1 where id=$1`, [t1.id]), /tidak boleh diubah/);
let t2 = (await as('bend', `insert into transactions (project_id, txn_type, amount, txn_date, status) values ($1,'perbelanjaan',5000,'2026-12-20','menunggu') returning id`, [TANDAS]))[0];
await rejects('spending above balance is blocked', () => as('ydp', `select review_transaction($1, true, null)`, [t2.id]), /melebihi baki/);
let t3 = (await as('bend', `insert into transactions (project_id, txn_type, amount, txn_date, status) values ($1,'perbelanjaan',400,'2026-12-20','menunggu') returning id`, [TANDAS]))[0];
await rejects('recorder cannot approve own record', () => as('bend', `select review_transaction($1, true, null)`, [t3.id]), /Semakan berganda/);
await ok('second person approves; balance = 600', async () => {
  await as('ydp', `select review_transaction($1, true, null)`, [t3.id]);
  eq(Number((await as('anon', `select baki from public_project_summary where slug='tandas'`))[0].baki), 600);
});
await rejects('rejection needs a reason', () => as('ydp', `select review_transaction($1, false, null)`, [t2.id]), /sebab/);
await rejects('PIC cannot void', () => as('pic', `select void_transaction($1, 'salah rekod')`, [t3.id]), /YDP atau Bendahari/);
await rejects('void needs a reason', () => as('ydp', `select void_transaction($1, '')`, [t3.id]), /sebab/);
await ok('YDP voids with reason; still public with reason', async () => {
  await as('ydp', `select void_transaction($1, 'Amaun salah direkod')`, [t3.id]);
  const r = await as('anon', `select status, void_reason from public_transactions where status='dibatalkan'`);
  eq(r.length, 1); eq(r[0].void_reason, 'Amaun salah direkod');
});
await ok('public transactions hide internal fields', async () => {
  const cols = Object.keys((await as('anon', `select * from public_transactions limit 1`))[0]);
  if (cols.some(c => ['internal_note', 'bank_ref', 'created_by'].includes(c))) throw new Error(cols.join());
});
await ok('cannot use a phase from another project', async () => {
  const ph = (await db.query(`select id from project_phases limit 1`)).rows[0].id;
  try { await as('bend', `insert into transactions (project_id, phase_id, txn_type, amount, txn_date) values ($1,$2,'komitmen',1,'2026-12-20')`, [await proj('air'), ph]); }
  catch (e) { if (/Fasa tidak sepadan/.test(e.message)) return true; throw e; }
  throw new Error('no error');
});

console.log('\n# Budgets');
await rejects('PIC cannot change budget', () => as('pic', `update projects set budget = 99999 where id=$1`, [TANDAS]), /YDP atau Bendahari/);
await ok('PIC can edit other project fields', () => as('pic', `update projects set summary = 'x' where id=$1`, [TANDAS]));
await ok('YDP can change budget', () => as('ydp', `update projects set budget = 40000 where id=$1`, [TANDAS]));
await rejects('PIC cannot verify phase complete', () => as('pic', `update project_phases set status='disahkan_siap' where project_id=$1 and phase_no=1`, [TANDAS]), /YDP atau Bendahari/);

console.log('\n# Aduan');
let cmp;
await ok('anon submits complaint (not anonymous)', async () => {
  cmp = (await as('anon', `select submit_complaint(p_category=>'keselamatan', p_description=>'Pagar belakang asrama rosak teruk.', p_anonymous=>false, p_name=>'Puan B', p_phone=>'0123', p_relationship=>'ibu_bapa') r`))[0].r;
  if (!/^ADN-[A-Z0-9]{6}$/.test(cmp.ref) || cmp.token.length !== 10) throw new Error(JSON.stringify(cmp));
});
await rejects('status check with wrong code fails', () => as('anon', `select complaint_status($1, 'WRONGCODE1')`, [cmp.ref]), /tidak sah/);
await ok('status check with right code works', async () =>
  eq((await as('anon', `select complaint_status($1, $2) r`, [cmp.ref.toLowerCase(), cmp.token]))[0].r.status, 'baru'));
await ok('honeypot pretends success but stores nothing', async () => {
  await as('anon', `select submit_complaint(p_category=>'lain', p_description=>'spam spam spam spam', p_website=>'http://x')`);
  eq((await db.query(`select count(*)::int c from complaints`)).rows[0].c, 1);
});
await ok('reporter group stored on the complaint', async () =>
  eq((await db.query(`select reporter_group from complaints`)).rows[0].reporter_group, 'ibu_bapa'));
await ok('Bendahari cannot see complaints (0 rows)', async () => eq((await as('bend', `select * from complaints`)).length, 0));
await ok('screener sets Red -> due in 2h, status screened', async () => {
  await as('saring', `update complaints set priority='merah' where ref_code=$1`, [cmp.ref]);
  const r = (await db.query(`select status, extract(epoch from due_at - now())/3600 h, screened_by from complaints`)).rows[0];
  eq(r.status, 'disaring'); if (Math.abs(r.h - 2) > 0.05) throw new Error('due ' + r.h); eq(r.screened_by, users.saring);
});
await rejects('screener without identity role cannot read contacts', () => as('saring', `select * from complaint_contacts`), /permission denied/);
await ok('identity role sees contact through the logged function', async () => {
  const id = (await db.query(`select id from complaints where ref_code=$1`, [cmp.ref])).rows[0].id;
  eq((await as('iden', `select view_complaint_contact($1) r`, [id]))[0].r.name, 'Puan B');
  const log = (await db.query(`select actor from audit_log where table_name='complaint_contacts' and action='VIEW' and record_id=$1`, [id])).rows;
  eq(log.length, 1); eq(log[0].actor, users.iden);
});
await rejects('identity table cannot be read directly, even by the identity role', () => as('iden', `select * from complaint_contacts`), /permission denied/);
await rejects('screener without identity role cannot call the identity function', async () => {
  const id = (await db.query(`select id from complaints where ref_code=$1`, [cmp.ref])).rows[0].id;
  await as('saring', `select view_complaint_contact($1)`, [id]);
}, /terhad/);
await ok('Pengetua can read complaints, not update', async () => {
  eq((await as('peng', `select * from complaints`)).length, 1);
  eq((await as('peng', `update complaints set status='selesai' returning id`)).length, 0);
});
await rejects('screener cannot change the description', () => as('saring', `update complaints set description='changed description here'`), /tidak boleh diubah/);
await ok('audit log omits complaint description and token hash', async () => {
  const r = (await db.query(`select new_data from audit_log where table_name='complaints'`)).rows;
  if (!r.length) throw new Error('no audit rows');
  if (r.some(x => 'description' in x.new_data || 'access_hash' in x.new_data)) throw new Error('leaked');
});
await ok('public complaint stats show counts; categories under 3 hidden', async () => {
  eq((await as('anon', `select sum(bil)::int s from public_complaint_stats`))[0].s, 1);
  eq((await as('anon', `select * from public_complaint_categories`)).length, 0);
});

console.log('\n# Donation notices');
let notice;
await ok('anon submits donation notice', async () => {
  notice = (await as('anon', `select submit_donation_notice('tandas', 250, '2026-12-19', 'DUITNOW123', 'En C', null, false, null) r`))[0].r;
  if (!/^SBG-\d{4}-\d{5}$/.test(notice.notice_no)) throw new Error(notice.notice_no);
});
await rejects('future payment date rejected', () => as('anon', `select submit_donation_notice('tandas', 10, '2099-01-01')`), /masa hadapan/);
await ok('Bendahari matches -> pending collection by Bendahari', async () => {
  const id = (await db.query(`select id from donation_notices`)).rows[0].id;
  const tx = (await as('bend', `select match_donation_notice($1, null, 'STMT-881') r`, [id]))[0].r;
  const t = (await db.query(`select status, created_by, amount from transactions where id=$1`, [tx])).rows[0];
  eq(t.status, 'menunggu'); eq(t.created_by, users.bend); eq(Number(t.amount), 250);
  await rejects('  same Bendahari cannot approve it', () => as('bend', `select review_transaction($1, true, null)`, [tx]), /Semakan berganda/);
});
await rejects('notice cannot be matched twice', async () => {
  const id = (await db.query(`select id from donation_notices`)).rows[0].id;
  await as('bend', `update donation_notices set status='pendua' where id=$1`, [id]);
}, /telah diproses/);

console.log('\n# Shop');
await ok('Kedai adds a product', () => as('kedai', `insert into products (name, price, unit_cost, stock, max_per_order) values ('Baju PIBG', 35, 20, 10, 5)`));
await rejects('shop closed by default', () => as('anon', `select place_order($1::jsonb, 'Puan A', '0131234567', 'ambil_sekolah')`,
  [JSON.stringify([{ product_id: '00000000-0000-0000-0000-000000000000', qty: 1 }])]), /ditutup/);
await db.exec(`update settings set value = value || '{"dibuka": true}' where key='kedai'`);
const pid = (await db.query(`select id from products`)).rows[0].id;
await rejects('negative quantity rejected', () => as('anon', `select place_order($1::jsonb, 'Puan A', '0131234567', 'ambil_sekolah')`,
  [JSON.stringify([{ product_id: pid, qty: -3 }])]), /Kuantiti/);
await rejects('fractional quantity rejected', () => as('anon', `select place_order($1::jsonb, 'Puan A', '0131234567', 'ambil_sekolah')`,
  [JSON.stringify([{ product_id: pid, qty: 1.5 }])]), /Kuantiti/);
let order;
await ok('order placed, stock reduced, totals from DB prices', async () => {
  order = (await as('anon', `select place_order($1::jsonb, 'Puan A', '0131234567', 'ambil_sekolah') r`, [JSON.stringify([{ product_id: pid, qty: 2 }])]))[0].r;
  eq(order.total, 70); eq((await db.query(`select stock from products`)).rows[0].stock, 8);
});
await ok('anon cannot see unit cost', async () => {
  if ('unit_cost' in (await as('anon', `select * from public_products`))[0]) throw new Error('unit_cost exposed');
});
await rejects('payment proof needs the check code', () => as('anon', `select submit_order_payment($1, 'WRONG', 'REF1')`, [order.order_no]), /tidak sah/);
await ok('payment proof with code works', () => as('anon', `select submit_order_payment($1, $2, 'REF1')`, [order.order_no, order.token]));
await ok('Kedai confirms payment -> pending sales collection', async () => {
  const oid = (await db.query(`select id from orders`)).rows[0].id;
  const tx = (await as('kedai', `select confirm_order_payment($1, 'STMT-9') r`, [oid]))[0].r;
  const t = (await db.query(`select source_category, project_id from transactions where id=$1`, [tx])).rows[0];
  eq(t.source_category, 'jualan_produk'); eq(t.project_id, await proj('dana-kecemerlangan'));
});
await rejects('paid order cannot be cancelled', async () => {
  const oid = (await db.query(`select id from orders`)).rows[0].id;
  await as('kedai', `select set_order_status($1, 'dibatalkan')`, [oid]);
}, /tidak dibenarkan/);
await ok('shop report visible to Kedai, empty for PIC', async () => {
  eq((await as('kedai', `select * from shop_report`)).length, 1);
  eq((await as('pic', `select * from shop_report`)).length, 0);
});

console.log('\n# Documents, settings, users');
await ok('PIC uploads a bank statement record (forced private)', () =>
  as('pic', `insert into documents (title, doc_type, storage_path, is_public) values ('Penyata Dis', 'penyata_bank', 'umum/p.pdf', true)`));
await ok('...and it is not public', async () => eq((await db.query(`select is_public from documents`)).rows[0].is_public, false));
await rejects('bank statement can never be published', async () => {
  const id = (await db.query(`select id from documents`)).rows[0].id;
  await as('ydp', `select set_document_public($1, true)`, [id]);
}, /Penyata bank/);
await ok('Setiausaha cannot touch payment settings (0 rows)', async () =>
  eq((await as('set', `update settings set value = value || '{"disahkan": true}' where key='bayaran' returning key`)).length, 0));
await ok('Bendahari can verify payment settings', async () =>
  eq((await as('bend', `update settings set value = value || '{"disahkan": true}' where key='bayaran' returning updated_by`))[0].updated_by, users.bend));
await rejects('non-superadmin cannot grant roles', () => as('ydp', `select grant_admin('x@test.my', 'X', array['ydp'])`), /superadmin/);
await rejects('grant_admin requires an invited user', () => as('sup', `select grant_admin('nobody@test.my', 'Nobody', array['pic'])`), /Jemput/);
await rejects('last superadmin cannot remove own role', () => as('sup', `update admin_users set roles = array['ydp'] where user_id = $1`, [users.sup]), /superadmin aktif/);
await ok('my_profile returns roles', async () => eq((await as('kedai', `select my_profile() r`))[0].r.roles[0], 'kedai'));
await ok('my_profile is null for anon', async () => eq((await as('anon', `select my_profile() r`))[0].r, null));

console.log('\n# PRD v2: announcements and tenders');
await ok('Setiausaha publishes; draft stays hidden', async () => {
  await as('set', `insert into announcements (title, category, status) values ('Mesyuarat AJK', 'mesyuarat', 'diterbitkan'), ('Draf', 'makluman', 'draf')`);
  eq((await as('anon', `select title from public_announcements`)).length, 1);
});
await ok('scheduled announcement hidden until its time', async () => {
  await as('set', `insert into announcements (title, category, status, publish_at) values ('Esok', 'program', 'diterbitkan', now() + interval '1 day')`);
  eq((await as('anon', `select title from public_announcements`)).length, 1);
});
await rejects('PIC cannot post announcements', () => as('pic', `insert into announcements (title, category) values ('x y z', 'makluman')`), /row-level security/);
await rejects('Bendahari cannot publish a tender result', () => as('bend',
  `insert into tenders (title, closing_at, status, result_published) values ('Sebut harga paip', now() + interval '7 days', 'dibuka', true)`), /YDP/);
await ok('tender result hidden until YDP publishes it', async () => {
  await as('bend', `insert into tenders (title, closing_at, status, awarded_vendor) values ('Sebut harga paip', now() - interval '1 day', 'dibuka', 'Syarikat X')`);
  const r = (await as('anon', `select status, awarded_vendor from public_tenders`))[0];
  eq(r.status, 'ditutup'); eq(r.awarded_vendor, null);
  await as('ydp', `update tenders set result_published = true, status = 'dianugerahkan'`);
  eq((await as('anon', `select awarded_vendor from public_tenders`))[0].awarded_vendor, 'Syarikat X');
});

console.log('\n# Web v2 (migration 0800)');
await rejects('closing an aduan without an outcome is refused', () => as('saring', `update complaints set status='ditutup'`), /closed_needs_outcome/);
await ok('closing with an outcome works', async () => eq((await as('saring', `update complaints set status='ditutup', outcome='diselesaikan' returning status`)).length, 1));
await ok('public project view exposes detail fields', async () => {
  await as('ydp', `update projects set category='fasiliti', manpower='Kontraktor', duration_days=90 where slug='tandas'`);
  const r = (await as('anon', `select category, manpower, duration_days from public_project_summary where slug='tandas'`))[0];
  eq(r.category, 'fasiliti'); eq(r.duration_days, 90);
});
await ok('public materials view lists materials', async () => {
  await as('pic', `insert into project_materials (project_id, item, quantity, unit, estimated_cost) values ($1, 'Mozek', 60, 'm²', 3600)`, [TANDAS]);
  eq((await as('anon', `select item from public_project_materials`))[0].item, 'Mozek');
});

console.log('\n# WhatsApp aduan alerts (migration 0900)');
const claim = () => as('service', `select * from claim_aduan_alerts()`);
const cid = async (ref) => (await db.query(`select id from complaints where ref_code=$1`, [ref])).rows[0].id;
await rejects('signed-in admin cannot claim alerts', () => as('saring', `select * from claim_aduan_alerts()`), /permission denied/);
await rejects('anon cannot set a WhatsApp number', () => as('anon', `select set_my_whatsapp('0123456789', true)`), /permission denied/);
await ok('alerts with nobody opted in are logged as no recipients', async () => {
  eq((await claim()).length, 0);
  const r = (await db.query(`select status from complaint_alerts`)).rows;
  if (r.some(x => x.status !== 'tiada_penerima')) throw new Error(JSON.stringify(r));
});
await ok('screener opts in; number normalised to 60...', async () =>
  eq((await as('saring', `select set_my_whatsapp('012-345 6789', true) r`))[0].r.whatsapp_phone, '60123456789'));
await rejects('invalid number refused', () => as('ydp', `select set_my_whatsapp('12345', true)`), /tidak sah/);
await rejects('opt-in without a number refused', () => as('ydp', `select set_my_whatsapp('', true)`), /Masukkan nombor/);
await ok('YDP and Pengetua opt in (+60 format accepted)', async () => {
  await as('ydp', `select set_my_whatsapp('+60 19-876 5432', true)`);
  await as('peng', `select set_my_whatsapp('0175550000', true)`);
  await as('pic', `select set_my_whatsapp('0112223333', true)`);
});
await ok('admins cannot read each other\'s numbers', async () => {
  eq((await as('ydp', `select * from admin_alert_prefs`)).length, 1);
  await rejects('  ...nor write the table directly', () => as('ydp', `update admin_alert_prefs set enabled=false`), /permission denied/);
});
await ok('opt-in list is masked and only for YDP/superadmin', async () => {
  const r = await as('ydp', `select * from admin_alert_optins()`);
  if (!r.length || r.some(x => !/^60•••••\d{3}$/.test(x.phone_hint))) throw new Error(JSON.stringify(r));
  eq((await as('pic', `select * from admin_alert_optins()`)).length, 0);
});
let urgent;
await ok('urgent new aduan -> one "segera" alert to screener + YDP only', async () => {
  urgent = (await as('anon', `select submit_complaint(p_category=>'keselamatan', p_description=>'Ada orang asing di asrama malam ini.', p_urgent=>true) r`))[0].r;
  const r = (await claim()).filter(x => x.ref_code === urgent.ref);
  eq(r.length, 1); eq(r[0].kind, 'segera');
  eq([...r[0].phones].sort().join(), '60123456789,60198765432');
  await as('service', `select finish_aduan_alert($1, 2, 0)`, [r[0].alert_id]);
});
await ok('same alert is never sent twice', async () => eq((await claim()).filter(x => x.ref_code === urgent.ref).length, 0));
await ok('alert row carries no complaint text', async () => {
  const cols = Object.keys((await db.query(`select * from complaint_alerts limit 1`)).rows[0]);
  if (cols.some(c => ['description', 'location', 'phones'].includes(c))) throw new Error(cols.join());
});
await ok('screener can read the alert log; PIC cannot', async () => {
  eq((await as('saring', `select status from complaint_alerts where complaint_id=$1`, [await cid(urgent.ref)]))[0].status, 'dihantar');
  eq((await as('pic', `select * from complaint_alerts`)).length, 0);
});
await ok('Red priority -> "merah" alert, not to the screener who set it', async () => {
  await as('saring', `update complaints set priority='merah' where ref_code=$1`, [urgent.ref]);
  const r = (await claim()).filter(x => x.ref_code === urgent.ref);
  eq(r.length, 1); eq(r[0].kind, 'merah'); eq(r[0].phones.join(), '60198765432');
  await as('service', `select finish_aduan_alert($1, 1, 0)`, [r[0].alert_id]);
});
await ok('overdue -> "lewat" alert also goes to Pengetua', async () => {
  await db.query(`update complaints set due_at = now() - interval '5 minutes' where ref_code=$1`, [urgent.ref]);
  const r = (await claim()).filter(x => x.ref_code === urgent.ref);
  eq(r.length, 1); eq(r[0].kind, 'lewat'); eq(r[0].phones.length, 3);
  await as('service', `select finish_aduan_alert($1, 0, 3, 'HTTP 401')`, [r[0].alert_id]);
});
await ok('failed alert retried after 10 minutes (attempt 2)', async () => {
  eq((await claim()).length, 0);
  await db.query(`update complaint_alerts set last_attempt_at = now() - interval '11 minutes' where status='gagal'`);
  const r = await claim(); eq(r.length, 1); eq(r[0].kind, 'lewat');
  eq((await db.query(`select attempts from complaint_alerts where id=$1`, [r[0].alert_id])).rows[0].attempts, 2);
  await as('service', `select finish_aduan_alert($1, 3, 0)`, [r[0].alert_id]);
});
await ok('opting out stops alerts', async () => {
  await as('ydp', `select set_my_whatsapp('0198765432', false)`);
  const u2 = (await as('anon', `select submit_complaint(p_category=>'disiplin', p_description=>'Pergaduhan di kantin tadi.', p_urgent=>true) r`))[0].r;
  const r = (await claim()).filter(x => x.ref_code === u2.ref);
  eq(r[0].phones.join(), '60123456789');
});
await ok('closed before sending -> skipped, not sent', async () => {
  const u3 = (await as('anon', `select submit_complaint(p_category=>'lain', p_description=>'Lampu koridor rosak sejak semalam.', p_urgent=>true) r`))[0].r;
  await db.query(`insert into complaint_alerts (complaint_id, kind, status, attempts, last_attempt_at) values ($1, 'segera', 'gagal', 1, now() - interval '1 hour')`, [await cid(u3.ref)]);
  await db.query(`update complaints set status='disaring' where ref_code=$1`, [u3.ref]);
  eq((await claim()).filter(x => x.ref_code === u3.ref).length, 0);
  eq((await db.query(`select status from complaint_alerts where complaint_id=$1`, [await cid(u3.ref)])).rows[0].status, 'tiada_penerima');
});
await ok('audit log records opt-in without the phone number', async () => {
  const r = (await db.query(`select new_data from audit_log where table_name='admin_alert_prefs'`)).rows;
  if (!r.length || JSON.stringify(r).match(/60\d{8}/)) throw new Error(JSON.stringify(r));
});

console.log('\n# PRD v2 gaps (migration 1000)');
await ok('monthly summary matches approved totals (DSH-05 reconciles with DSH-01)', async () => {
  const m = await as('anon', `select sum(kutipan)::numeric k, sum(perbelanjaan)::numeric p from public_monthly_summary`);
  const s = await as('anon', `select sum(kutipan)::numeric k, sum(perbelanjaan)::numeric p from public_project_summary`);
  eq(Number(m[0].k), Number(s[0].k)); eq(Number(m[0].p), Number(s[0].p));
  if (!(Number(m[0].k) > 0)) throw new Error('no data');
});
await rejects('anon cannot run the retention purge', () => as('anon', `select private.purge_personal_data()`), /permission denied/);
await ok('retention purge removes old personal data only', async () => {
  await db.query(`update complaints set status='ditutup', outcome='diselesaikan'`);
  await db.exec(`set session_replication_role = replica`);
  await db.query(`update complaints set updated_at = now() - interval '13 months' where ref_code=$1`, [cmp.ref]);
  await db.exec(`set session_replication_role = origin`);
  const before = (await db.query(`select count(*)::int c from complaint_contacts`)).rows[0].c;
  const r = (await db.query(`select private.purge_personal_data() r`)).rows[0].r;
  eq(r.aduan_contacts, 1);
  eq((await db.query(`select count(*)::int c from complaint_contacts`)).rows[0].c, before - 1);
  eq((await db.query(`select private.purge_personal_data() r`)).rows[0].r.aduan_contacts, 0);
});

console.log('\n# PRD v2 Should (migration 1100)');
// ADM-06
await ok('approver without an authenticator keeps approver rights', async () =>
  eq((await as('bend', `select my_mfa_status() r`))[0].r.satisfied, true));
await db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [users.bend]);
let t9 = (await as('pic', `insert into transactions (project_id, txn_type, source_category, amount, txn_date, status) values ($1,'kutipan','derma',50,'2026-12-20','menunggu') returning id`, [TANDAS]))[0];
await rejects('with authenticator set up, a password-only session cannot approve', () => as('bend', `select review_transaction($1, true, null)`, [t9.id]), /YDP atau Bendahari/);
await ok('status says the code is still needed', async () => {
  const r = (await as('bend', `select my_mfa_status() r`))[0].r; eq(r.has_factor, true); eq(r.satisfied, false);
});
await ok('password-only session still counts as an admin (can open Akaun saya)', async () =>
  eq((await as('bend', `select my_profile() r`))[0].r.roles.join(), 'bendahari'));
await ok('after the authenticator code (aal2) the Bendahari can approve', async () => {
  AAL = 'aal2';
  try { await as('bend', `select review_transaction($1, true, null)`, [t9.id]); } finally { AAL = 'aal1'; }
});
await ok('unverified factors do not lock anyone out', async () => {
  await db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'unverified')`, [users.ydp]);
  eq((await as('ydp', `select my_mfa_status() r`))[0].r.satisfied, true);
});
// DON-03
const slip = 'slip/' + crypto.randomUUID() + '.jpg';
await ok('anyone can upload a slip under slip/<uuid>', () => as('anon', `insert into storage.objects (bucket_id, name) values ('bukti', $1)`, [slip]));
await rejects('other names in the private bucket are refused', () => as('anon', `insert into storage.objects (bucket_id, name) values ('bukti', 'dokumen/x.pdf')`), /row-level security/);
await rejects('unsupported slip type refused', () => as('anon', `insert into storage.objects (bucket_id, name) values ('bukti', $1)`, ['slip/' + crypto.randomUUID() + '.exe']), /row-level security/);
await ok('notice with slip accepted', async () => {
  const r = (await as('anon', `select submit_donation_notice(p_project_slug=>'tandas', p_amount=>80, p_paid_date=>'2026-12-19', p_slip_path=>$1) r`, [slip]))[0].r;
  eq((await db.query(`select slip_path from donation_notices where notice_no=$1`, [r.notice_no])).rows[0].slip_path, slip);
});
await rejects('the same slip cannot be reused', () => as('anon', `select submit_donation_notice(p_project_slug=>'tandas', p_amount=>80, p_paid_date=>'2026-12-19', p_slip_path=>$1)`, [slip]), /telah digunakan/);
await rejects('a slip that was never uploaded is refused', () => as('anon', `select submit_donation_notice(p_project_slug=>'tandas', p_amount=>80, p_paid_date=>'2026-12-19', p_slip_path=>$1)`, ['slip/' + crypto.randomUUID() + '.png']), /tidak dijumpai/);
await ok('anon cannot read slips', async () => eq((await as('anon', `select * from storage.objects where name=$1`, [slip])).length, 0));
await ok('Setiausaha and PIC cannot read slips', async () => {
  eq((await as('set', `select * from storage.objects where name=$1`, [slip])).length, 0);
  eq((await as('pic', `select * from storage.objects where name=$1`, [slip])).length, 0);
});
await ok('YDP can read slips', async () => eq((await as('ydp', `select * from storage.objects where name=$1`, [slip])).length, 1));
await ok('PIC can still read ordinary evidence files', async () => {
  await db.query(`insert into storage.objects (bucket_id, name) values ('bukti', 'bukti/resit-1.pdf')`);
  eq((await as('pic', `select * from storage.objects where name='bukti/resit-1.pdf'`)).length, 1);
});
await ok('old 8-argument calls still work', async () =>
  /^SBG-/.test((await as('anon', `select submit_donation_notice('tandas', 10, '2026-12-19', 'REF1', null, null, false, null) r`))[0].r.notice_no));

console.log("\nAPI grants (migration 1200: no automatic table grants, as on the live project)");
await ok("superadmin can read settings (the reported error)", async () => (await as("sup", "select key from settings")).length > 0);
await ok("superadmin can update a settings row it owns", async () => { await as("sup", "update settings set value = value where key = (select key from settings where key not in ('bayaran','kedai') limit 1)"); });
users.stranger = (await db.query("insert into auth.users (email) values ('stranger@test.my') returning id")).rows[0].id;
await ok("signed-in user without an admin role sees no transactions or settings rows beyond public ones", async () => {
  eq((await as("stranger", "select id from transactions")).length, 0);
  eq((await as("stranger", "select key from settings where not is_public")).length, 0);
});
{ const pid = (await db.query("select id from projects limit 1")).rows[0].id;
  await rejects("signed-in user without a role cannot add a transaction", () => as("stranger", "insert into transactions (txn_type, amount, txn_date, project_id) values ('kutipan', 1, current_date, $1)", [pid]), /row-level security|peranan|denied/i); }
await rejects("no write access through public views", () => as("sup", "update public_products set name = name"), /permission denied/);
await rejects("complaint contacts still not directly readable", () => as("sup", "select * from complaint_contacts"), /permission denied/);
await rejects("audit log still insert-only", () => as("sup", "delete from audit_log"), /permission denied/);
await rejects("anon still has no direct table access", () => as("anon", "select * from transactions"), /permission denied/);

console.log("\nSuperadmin manages admins (Pengguna & peranan)");
const newId = (await db.query("insert into auth.users (email) values ('new.pic@test.my') returning id")).rows[0].id;
users.newpic = newId;
await ok("superadmin gives an invited account the PIC role", async () => {
  await as("sup", "select grant_admin('New.PIC@test.my', 'Cikgu Baru', array['pic'])");
  const r = (await db.query("select roles, active, email from admin_users where user_id=$1", [newId])).rows[0];
  eq(r.roles.join(), "pic"); eq(r.active, true); eq(r.email, "new.pic@test.my");
});
await ok("the new PIC can use PIC features straight away", async () => eq((await as("newpic", "select (select public.has_role('pic')) ok"))[0].ok, true));
await ok("superadmin edits roles (Ubah): PIC + Setiausaha", async () => {
  await as("sup", "update admin_users set roles = array['pic','setiausaha'] where user_id=$1", [newId]);
  eq((await db.query("select roles from admin_users where user_id=$1", [newId])).rows[0].roles.join(), "pic,setiausaha");
});
await ok("superadmin deactivates an account; it loses access", async () => {
  await as("sup", "update admin_users set active = false where user_id=$1", [newId]);
  eq((await as("newpic", "select (select public.is_admin()) ok"))[0].ok, false);
});
await ok("superadmin can list all admins", async () => (await as("sup", "select user_id from admin_users")).length >= 8);
await rejects("a YDP cannot change roles directly", () => as("ydp", "update admin_users set roles = array['superadmin'] where user_id=$1 returning 1", [users.ydp]).then((r) => { if (!r.length) throw new Error("no rows (blocked by RLS)"); }), /no rows|denied|row-level/);

console.log("\nPengumuman: posters, seminars, meetings (migration 1300)");
let annId;
await ok("superadmin adds an event poster", async () => {
  annId = (await as("sup", "insert into announcements (title, category, status, image_path) values ('Poster Hari Sukan', 'poster', 'diterbitkan', 'pengumuman/poster.png') returning id"))[0].id;
});
await ok("superadmin updates it", async () => { await as("sup", "update announcements set title = 'Poster Hari Sukan 2027' where id = $1", [annId]); });
await ok("seminar and meeting-schedule categories accepted (Setiausaha)", async () => {
  await as("set", "insert into announcements (title, category, event_start, venue) values ('Seminar Keibubapaan', 'seminar', now() + interval '10 days', 'Dewan')");
  await as("set", "insert into announcements (title, category, event_start) values ('Mesyuarat AJK Bil. 1', 'mesyuarat', now() + interval '7 days')");
});
await ok("published poster visible to the public", async () => eq((await as("anon", "select category from public_announcements where id = $1", [annId]))[0].category, "poster"));
await rejects("unknown category refused", () => as("sup", "insert into announcements (title, category) values ('X x x', 'iklan')"), /check constraint/);
await rejects("Bendahari cannot add announcements", () => as("bend", "insert into announcements (title, category) values ('Notis', 'makluman')"), /row-level security/);
await ok("superadmin deletes it", async () => {
  await as("sup", "delete from announcements where id = $1", [annId]);
  eq((await db.query("select count(*)::int n from announcements where id = $1", [annId])).rows[0].n, 0);
});
await ok("public file bucket accepts PDF and 5 MB files", async () => {
  const b = (await db.query("select file_size_limit, allowed_mime_types from storage.buckets where id = 'awam'")).rows[0];
  eq(Number(b.file_size_limit), 5242880); eq(b.allowed_mime_types.includes("application/pdf"), true);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

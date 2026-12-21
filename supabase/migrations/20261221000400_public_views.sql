-- SINERGY PIBG · 0400 · Public views
--
-- Parents never read base tables. These views run with the owner's rights and
-- expose only safe columns of approved / published data (BR-01). Internal notes,
-- bank references, creator ids and unit costs are never included.

create or replace view public.public_project_summary as
select p.id, p.slug, p.name, p.pillar, p.priority_label, p.summary, p.description,
       p.budget, p.budget_label, p.budget_status, p.status_text, p.pic_text, p.scope,
       p.is_featured, p.is_fund, p.sort, p.updated_at,
       f.kutipan, f.komitmen, f.perbelanjaan, f.baki,
       (select count(*) from public.transactions t
         where t.project_id = p.id and t.status = 'diluluskan')::int as bil_transaksi
from public.projects p
cross join lateral private.fund(p.id, null) f
where p.is_public;

create or replace view public.public_phase_summary as
select ph.id, ph.id as phase_id, ph.project_id, ph.phase_no, ph.name, ph.budget, ph.status,
       ph.progress_pct, ph.progress_verified, ph.description, ph.pic_text, ph.target_date, ph.updated_at,
       f.kutipan, f.komitmen, f.perbelanjaan, f.baki
from public.project_phases ph
join public.projects p on p.id = ph.project_id and p.is_public
cross join lateral private.fund(ph.project_id, ph.id) f;

create or replace view public.public_source_summary as
select t.project_id, t.source_category, sum(t.amount) as jumlah, count(*)::int as bil
from public.transactions t
join public.projects p on p.id = t.project_id and p.is_public
where t.status = 'diluluskan' and t.txn_type = 'kutipan'
group by t.project_id, t.source_category;

create or replace view public.public_transactions as
select t.ref_no, t.project_id, p.name as project_name, p.slug as project_slug, ph.phase_no,
       t.txn_type, t.source_category, t.amount, t.txn_date, t.public_note, t.status,
       t.reviewed_at as approved_at, t.void_reason
from public.transactions t
join public.projects p on p.id = t.project_id and p.is_public
left join public.project_phases ph on ph.id = t.phase_id
where t.status in ('diluluskan', 'dibatalkan');

create or replace view public.public_documents as
select d.id, d.project_id, d.phase_id, d.transaction_id, d.title, d.doc_type, d.storage_path,
       d.mime_type, d.size_bytes, d.published_at, d.created_at
from public.documents d
where d.is_public and d.doc_type <> 'penyata_bank';

create or replace view public.public_products as
select id, sku, name, description, category, price, stock, max_per_order, image_path, sort
from public.products
where active;

-- Admin-only report: runs with the caller's rights, so RLS on orders applies.
create or replace view public.shop_report with (security_invoker = true) as
select date_trunc('month', o.created_at at time zone 'Asia/Kuala_Lumpur')::date as bulan,
       count(*)::int as bil_pesanan,
       sum(o.total) as hasil,
       sum(o.cost_total) as kos,
       sum(o.total - o.cost_total) as lebihan
from public.orders o
where o.status in ('dibayar', 'sedia', 'selesai')
group by 1;

grant select on public.public_project_summary, public.public_phase_summary, public.public_source_summary,
               public.public_transactions, public.public_documents, public.public_products
  to anon, authenticated;
grant select on public.shop_report to authenticated;
revoke all on public.shop_report from anon;

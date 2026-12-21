-- SINERGY PIBG · 0800 · Changes needed by web app v2
--   * public project / phase views expose the PRD PRJ-02 detail fields
--   * ADU-05: closing an aduan requires an outcome (the admin screen now asks for it)

-- New columns are appended at the end (CREATE OR REPLACE VIEW cannot reorder).
create or replace view public.public_project_summary as
select p.id, p.slug, p.name, p.pillar, p.priority_label, p.summary, p.description,
       p.budget, p.budget_label, p.budget_status, p.status_text, p.pic_text, p.scope,
       p.is_featured, p.is_fund, p.sort, p.updated_at,
       f.kutipan, f.komitmen, f.perbelanjaan, f.baki,
       (select count(*) from public.transactions t
         where t.project_id = p.id and t.status = 'diluluskan')::int as bil_transaksi,
       p.category, p.specifications, p.manpower, p.start_date, p.duration_days
from public.projects p
cross join lateral private.fund(p.id, null) f
where p.is_public;

create or replace view public.public_phase_summary as
select ph.id, ph.id as phase_id, ph.project_id, ph.phase_no, ph.name, ph.budget, ph.status,
       ph.progress_pct, ph.progress_verified, ph.description, ph.pic_text, ph.target_date, ph.updated_at,
       f.kutipan, f.komitmen, f.perbelanjaan, f.baki,
       ph.manpower, ph.start_date, ph.duration_days
from public.project_phases ph
join public.projects p on p.id = ph.project_id and p.is_public
cross join lateral private.fund(ph.project_id, ph.id) f;

-- NOT VALID: applies to every new or changed row; older closed cases are left as they are.
alter table public.complaints add constraint closed_needs_outcome
  check (status <> 'ditutup' or outcome is not null) not valid;

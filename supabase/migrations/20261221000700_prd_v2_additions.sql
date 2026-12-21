-- SINERGY PIBG · 0700 · PRD v2 additions (not yet used by the current frontend)
--   PRJ-02  structured project details and materials
--   ADU-01  reporter group stored on the aduan itself (works for anonymous reports)
--   ADU-05  closing outcome
--   ADU-06  public aduan statistics (counts only)
--   ANN-*   announcements and programmes
--   TEN-*   tender notices, results and conflict-of-interest declarations

-- ---------------------------------------------------------------------------
-- PRJ-02: project details
-- ---------------------------------------------------------------------------
alter table public.projects
  add column category       text check (category in ('fasiliti','kebajikan','akademik','keselamatan','teknologi','lain')),
  add column specifications text,
  add column manpower       text,
  add column start_date     date,
  add column duration_days  int check (duration_days > 0);

alter table public.project_phases
  add column manpower      text,
  add column start_date    date,
  add column duration_days int check (duration_days > 0);

create table public.project_materials (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects (id) on delete cascade,
  phase_id       uuid references public.project_phases (id) on delete cascade,
  item           text not null check (length(item) between 2 and 160),
  quantity       numeric(12,2) check (quantity > 0),
  unit           text,
  estimated_cost numeric(12,2) check (estimated_cost >= 0),
  sort           int not null default 0,
  created_at     timestamptz not null default now()
);
alter table public.project_materials enable row level security;
revoke all on public.project_materials from anon;
create policy materials_read on public.project_materials for select to authenticated
  using ((select public.is_admin()));
create policy materials_write on public.project_materials for all to authenticated
  using ((select public.has_role('ydp', 'setiausaha', 'bendahari', 'pic')))
  with check ((select public.has_role('ydp', 'setiausaha', 'bendahari', 'pic')));

create or replace view public.public_project_materials as
select m.id, m.project_id, m.phase_id, m.item, m.quantity, m.unit, m.estimated_cost, m.sort
from public.project_materials m
join public.projects p on p.id = m.project_id and p.is_public;

-- ---------------------------------------------------------------------------
-- ADU-01 / ADU-05: reporter group and outcome
-- ---------------------------------------------------------------------------
alter table public.complaints
  add column reporter_group text check (reporter_group in ('ibu_bapa','murid','guru','staf','ajk_pibg','komuniti','lain')),
  add column outcome        text check (outcome in ('diselesaikan','tiada_tindakan','pendua','ditarik_balik'));
-- PRD ADU-05 (an outcome is required when closing) is enforced in migration 0800.

alter table public.complaint_contacts drop constraint if exists complaint_contacts_relationship_check;
alter table public.complaint_contacts add constraint complaint_contacts_relationship_check
  check (relationship in ('ibu_bapa','murid','guru','staf','ajk_pibg','komuniti','lain'));

-- Replace submit_complaint with a version that also accepts p_reporter_group.
-- The current frontend still works: it sends p_relationship, used as the group.
drop function public.submit_complaint(text, text, text, date, boolean, boolean, text, text, text, text, text);
create function public.submit_complaint(
  p_category text, p_description text, p_location text default null,
  p_incident_date date default null, p_urgent boolean default false,
  p_anonymous boolean default true, p_name text default null, p_phone text default null,
  p_email text default null, p_relationship text default null, p_website text default null,
  p_reporter_group text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ref text := 'ADN-' || public.random_code(6);
  v_token text := public.random_code(10);
  v_id uuid;
begin
  if coalesce(p_website, '') <> '' then
    return jsonb_build_object('ref', v_ref, 'token', v_token);
  end if;
  if not coalesce((select (value ->> 'dibuka')::boolean from public.settings where key = 'aduan'), false) then
    raise exception 'Saluran aduan ditutup buat sementara.';
  end if;

  insert into public.complaints (ref_code, access_hash, category, description, location, incident_date,
                                 urgent_flag, reporter_group)
  values (v_ref, public.hash_token(v_token), p_category, trim(p_description),
          nullif(trim(p_location), ''), p_incident_date, coalesce(p_urgent, false),
          coalesce(p_reporter_group, p_relationship))
  returning id into v_id;

  if not coalesce(p_anonymous, true) then
    insert into public.complaint_contacts (complaint_id, name, phone, email, relationship)
    values (v_id, nullif(trim(p_name), ''), nullif(trim(p_phone), ''), nullif(lower(trim(p_email)), ''),
            coalesce(p_relationship, p_reporter_group));
  end if;

  return jsonb_build_object('ref', v_ref, 'token', v_token);
end $$;
revoke execute on function public.submit_complaint(text, text, text, date, boolean, boolean, text, text, text, text, text, text) from public;
grant execute on function public.submit_complaint(text, text, text, date, boolean, boolean, text, text, text, text, text, text)
  to anon, authenticated;

-- ADU-06: public statistics, counts only. Categories with fewer than 3 cases in
-- a month are hidden so that no one can be identified.
create or replace view public.public_complaint_stats as
select date_trunc('month', created_at at time zone 'Asia/Kuala_Lumpur')::date as bulan,
       coalesce(priority, 'belum_disaring') as priority,
       status,
       count(*)::int as bil,
       count(*) filter (where due_at is not null and status in ('selesai','ditutup') and updated_at <= due_at)::int
         as bil_dalam_tempoh
from public.complaints
group by 1, 2, 3;

create or replace view public.public_complaint_categories as
select date_trunc('month', created_at at time zone 'Asia/Kuala_Lumpur')::date as bulan,
       category, count(*)::int as bil
from public.complaints
group by 1, 2
having count(*) >= 3;

-- ---------------------------------------------------------------------------
-- ANN: announcements and programmes
-- ---------------------------------------------------------------------------
create table public.announcements (
  id              uuid primary key default gen_random_uuid(),
  title           text not null check (length(title) between 3 and 200),
  category        text not null check (category in ('makluman','mesyuarat','program','bajet','sumbangan')),
  summary         text check (length(summary) <= 300),
  body            text,
  image_path      text,      -- storage bucket "awam"
  attachment_path text,      -- storage bucket "awam" (PDF)
  status          text not null default 'draf' check (status in ('draf','diterbitkan','diarkib')),
  publish_at      timestamptz,
  pinned_until    timestamptz,
  event_start     timestamptz,
  event_end       timestamptz,
  venue           text,
  created_by      uuid not null default auth.uid() references auth.users (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (event_end is null or event_start is null or event_end >= event_start)
);
create trigger set_updated_at before update on public.announcements
  for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.announcements
  for each row execute function private.audit();

alter table public.announcements enable row level security;
revoke all on public.announcements from anon;
create policy ann_read on public.announcements for select to authenticated
  using ((select public.is_admin()));
create policy ann_write on public.announcements for all to authenticated
  using ((select public.has_role('setiausaha', 'ydp')))
  with check ((select public.has_role('setiausaha', 'ydp')));

create or replace view public.public_announcements as
select id, title, category, summary, body, image_path, attachment_path, event_start, event_end, venue,
       coalesce(publish_at, created_at) as published_at,
       (pinned_until is not null and pinned_until > now()) as pinned
from public.announcements
where status = 'diterbitkan' and (publish_at is null or publish_at <= now());

-- ---------------------------------------------------------------------------
-- TEN: tenders / quotations (notices and results only, no online bidding)
-- ---------------------------------------------------------------------------
create sequence if not exists public.tender_ref_seq start 1;
create table public.tenders (
  id               uuid primary key default gen_random_uuid(),
  ref_no           text not null unique default
                     ('SH-' || public.myt_year() || '-' || lpad(nextval('public.tender_ref_seq')::text, 3, '0')),
  project_id       uuid references public.projects (id),
  phase_id         uuid references public.project_phases (id),
  title            text not null check (length(title) between 3 and 200),
  scope            text,
  how_to_submit    text,
  contact          text,
  document_path    text,   -- storage bucket "awam"
  closing_at       timestamptz not null,
  status           text not null default 'draf' check (status in ('draf','dibuka','ditutup','dianugerahkan','dibatalkan')),
  quotes_received  int check (quotes_received >= 0),
  awarded_vendor   text,
  awarded_amount   numeric(12,2) check (awarded_amount >= 0),
  award_date       date,
  award_reason     text,
  result_published boolean not null default false,
  result_approved_by uuid references auth.users (id),
  created_by       uuid not null default auth.uid() references auth.users (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger set_updated_at before update on public.tenders
  for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.tenders
  for each row execute function private.audit();

-- TEN-03: only the YDP can publish a result.
create or replace function public.guard_tenders()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_api_call() and new.result_published
     and (tg_op = 'INSERT' or not old.result_published) then
    if not public.has_role('ydp') then
      raise exception 'Keputusan sebut harga hanya boleh diterbitkan oleh YDP.';
    end if;
    new.result_approved_by := auth.uid();
  end if;
  return new;
end $$;
create trigger guard_tenders before insert or update on public.tenders
  for each row execute function public.guard_tenders();

alter table public.tenders enable row level security;
revoke all on public.tenders from anon;
create policy tenders_read on public.tenders for select to authenticated
  using ((select public.is_admin()));
create policy tenders_write on public.tenders for all to authenticated
  using ((select public.has_role('ydp', 'bendahari', 'setiausaha')))
  with check ((select public.has_role('ydp', 'bendahari', 'setiausaha')));

create table public.tender_declarations (
  tender_id    uuid not null references public.tenders (id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users (id),
  has_conflict boolean not null,
  note         text,
  declared_at  timestamptz not null default now(),
  primary key (tender_id, user_id)
);
alter table public.tender_declarations enable row level security;
revoke all on public.tender_declarations from anon;
create policy decl_read on public.tender_declarations for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role('ydp')));
create policy decl_insert on public.tender_declarations for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_admin()));

create or replace view public.public_tenders as
select t.id, t.ref_no, t.project_id, p.name as project_name, t.title, t.scope, t.how_to_submit, t.contact,
       t.document_path, t.closing_at,
       case when t.status = 'dibuka' and t.closing_at < now() then 'ditutup' else t.status end as status,
       case when t.result_published then t.quotes_received end as quotes_received,
       case when t.result_published then t.awarded_vendor end as awarded_vendor,
       case when t.result_published then t.awarded_amount end as awarded_amount,
       case when t.result_published then t.award_date end as award_date,
       case when t.result_published then t.award_reason end as award_reason
from public.tenders t
left join public.projects p on p.id = t.project_id
where t.status <> 'draf';

-- ---------------------------------------------------------------------------
-- Public view grants
-- ---------------------------------------------------------------------------
grant select on public.public_project_materials, public.public_complaint_stats, public.public_complaint_categories,
               public.public_announcements, public.public_tenders
  to anon, authenticated;

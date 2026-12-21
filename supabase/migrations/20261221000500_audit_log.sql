-- SINERGY PIBG · 0500 · Audit log (PRD ADM-04)
-- Insert-only: written by triggers, readable by YDP, Bendahari and Superadmin,
-- and there are no update/delete policies, so the app cannot change it.

create table public.audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  record_id  text,
  action     text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor      uuid,
  at         timestamptz not null default now(),
  old_data   jsonb,
  new_data   jsonb
);
create index on public.audit_log (table_name, at desc);
create index on public.audit_log (at desc);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon;
revoke insert, update, delete, truncate on public.audit_log from authenticated;
create policy audit_read on public.audit_log for select to authenticated
  using ((select public.has_role('ydp', 'bendahari', 'superadmin')));

create or replace function private.audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  hidden text[];
  o jsonb;
  n jsonb;
begin
  -- Never copy secrets or personal data into the log. A complaint's description
  -- is confidential to the screeners, so it is left out too.
  hidden := array['access_hash', 'customer_phone', 'donor_phone', 'updated_at'];
  if tg_table_name = 'complaints' then
    hidden := hidden || array['description'];
  end if;
  if tg_op <> 'INSERT' then o := to_jsonb(old) - hidden; end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new) - hidden; end if;
  if tg_op = 'UPDATE' and o = n then
    return null; -- nothing meaningful changed
  end if;
  insert into public.audit_log (table_name, record_id, action, actor, old_data, new_data)
  values (tg_table_name,
          coalesce(n ->> 'id', o ->> 'id', n ->> 'key', o ->> 'key', n ->> 'user_id', o ->> 'user_id'),
          tg_op, auth.uid(), o, n);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['transactions','projects','project_phases','documents','complaints',
                           'donation_notices','orders','products','settings','admin_users','tasks'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function private.audit()', t);
  end loop;
end $$;

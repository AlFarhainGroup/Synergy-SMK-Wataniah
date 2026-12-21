-- SINERGY PIBG · 0900 · Urgent aduan alerts by WhatsApp (PRD ADU-07)
--
-- How it works
--   1. Each AJK member opts in under "Akaun saya" with their own WhatsApp number
--      (admin_alert_prefs). Only that person can read their number.
--   2. Every 2 minutes pg_cron calls the Edge Function `aduan-alert`
--      (see supabase/alerts_schedule.sql). The function runs as service_role and
--      calls claim_aduan_alerts(), sends one WhatsApp template per recipient,
--      then reports the result with finish_aduan_alert().
--   3. complaint_alerts records every alert once per (complaint, kind), so the
--      same alert is never sent twice, and screeners can see what was sent.
--
-- Alert kinds
--   segera : the reporter ticked "urgent" and nobody has screened it yet (status baru)
--   merah  : a screener set Red priority (the screener who set it is not alerted)
--   lewat  : the response deadline (due_at) has passed and the case is still open
-- Recipients: active admins with role aduan_penyaring or ydp who opted in;
-- Pengetua is added for `lewat`. Only cases from the last 30 days are considered.
--
-- Privacy (PDPA): the message carries the reference no., category, alert kind,
-- deadline and a link to the admin panel. It never carries the complaint text,
-- location or anything about the reporter.

-- ---------------------------------------------------------------------------
-- Opt-in preferences (one row per admin, readable only by its owner)
-- ---------------------------------------------------------------------------
create table public.admin_alert_prefs (
  user_id        uuid primary key references public.admin_users (user_id) on delete cascade,
  whatsapp_phone text check (whatsapp_phone ~ '^[1-9][0-9]{9,14}$'),
  enabled        boolean not null default false,
  consent_at     timestamptz,
  updated_at     timestamptz not null default now(),
  constraint enabled_needs_phone check (not enabled or whatsapp_phone is not null)
);

alter table public.admin_alert_prefs enable row level security;
revoke all on public.admin_alert_prefs from anon;
revoke insert, update, delete, truncate on public.admin_alert_prefs from authenticated;
create policy alert_prefs_own on public.admin_alert_prefs for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Alert log
-- ---------------------------------------------------------------------------
create table public.complaint_alerts (
  id              uuid primary key default gen_random_uuid(),
  complaint_id    uuid not null references public.complaints (id) on delete cascade,
  kind            text not null check (kind in ('segera', 'merah', 'lewat')),
  status          text not null default 'menghantar'
                  check (status in ('menghantar', 'dihantar', 'sebahagian', 'gagal', 'tiada_penerima', 'ujian')),
  recipients      int not null default 0,
  sent            int not null default 0,
  attempts        int not null default 1,
  error           text check (length(error) <= 500),
  created_at      timestamptz not null default now(),
  last_attempt_at timestamptz not null default now(),
  unique (complaint_id, kind)
);
create index on public.complaint_alerts (status, last_attempt_at);

alter table public.complaint_alerts enable row level security;
revoke all on public.complaint_alerts from anon;
revoke insert, update, delete, truncate on public.complaint_alerts from authenticated;
create policy alerts_read on public.complaint_alerts for select to authenticated
  using ((select public.has_role('aduan_penyaring', 'ydp', 'pengetua')));

-- ---------------------------------------------------------------------------
-- Signed-in admin: read and set own WhatsApp number
-- ---------------------------------------------------------------------------
create or replace function public.my_alert_prefs()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('whatsapp_phone', p.whatsapp_phone, 'enabled', p.enabled, 'consent_at', p.consent_at)
  from public.admin_alert_prefs p
  where p.user_id = auth.uid()
$$;

-- Accepts 012-345 6789, +60 12-345 6789, 60123456789 ... and stores 60123456789.
create or replace function public.set_my_whatsapp(p_phone text, p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[\s\-\+\(\)\.]', '', 'g');
begin
  if not public.is_admin() then
    raise exception 'Hanya pentadbir aktif.';
  end if;
  if v_phone = '' then
    v_phone := null;
  else
    if v_phone ~ '^0' then v_phone := '6' || v_phone; end if;
    if v_phone !~ '^[1-9][0-9]{9,14}$' or (v_phone ~ '^60' and v_phone !~ '^601[0-9]{8,9}$') then
      raise exception 'Nombor WhatsApp tidak sah. Contoh: 012-345 6789';
    end if;
  end if;
  if coalesce(p_enabled, false) and v_phone is null then
    raise exception 'Masukkan nombor WhatsApp untuk menerima makluman.';
  end if;

  insert into public.admin_alert_prefs as p (user_id, whatsapp_phone, enabled, consent_at, updated_at)
  values (auth.uid(), v_phone, coalesce(p_enabled, false),
          case when p_enabled then now() end, now())
  on conflict (user_id) do update
    set whatsapp_phone = excluded.whatsapp_phone,
        enabled        = excluded.enabled,
        consent_at     = case when excluded.enabled and not p.enabled then now()
                              when excluded.enabled then p.consent_at end,
        updated_at     = now();
  return public.my_alert_prefs();
end $$;

-- For the Pengguna page: who has alerts on, with the number masked.
create or replace function public.admin_alert_optins()
returns table (user_id uuid, enabled boolean, phone_hint text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.enabled,
         case when p.whatsapp_phone is not null
              then left(p.whatsapp_phone, 2) || '•••••' || right(p.whatsapp_phone, 3) end
  from public.admin_alert_prefs p
  where public.has_role('superadmin', 'ydp')
$$;

-- ---------------------------------------------------------------------------
-- Used only by the Edge Function (service_role)
-- ---------------------------------------------------------------------------
create or replace function private.alert_phones(p_kind text, p_screened_by uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct p.whatsapp_phone order by p.whatsapp_phone), '{}')
  from public.admin_alert_prefs p
  join public.admin_users u on u.user_id = p.user_id
  where p.enabled and p.whatsapp_phone is not null and u.active
    and (u.roles && array['aduan_penyaring', 'ydp']::text[]
         or (p_kind = 'lewat' and 'pengetua' = any (u.roles)))
    and not (p_kind = 'merah' and u.user_id is not distinct from p_screened_by)
$$;

-- Creates the alerts that are due (at most once per complaint and kind), picks up
-- failed ones for a retry (max 3 attempts, 10 minutes apart) and returns what to send.
create or replace function public.claim_aduan_alerts(p_limit int default 25)
returns table (alert_id uuid, complaint_id uuid, ref_code text, category text, priority text,
               kind text, due_at timestamptz, phones text[])
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
begin
  -- Only one run at a time (pg_cron may overlap a slow run).
  if not pg_try_advisory_xact_lock(hashtext('aduan-alert')) then
    return;
  end if;

  with due as (
    select c.id, 'segera'::text as kind, c.created_at as at from public.complaints c
     where c.urgent_flag and c.status = 'baru' and c.created_at > now() - interval '30 days'
    union all
    select c.id, 'merah', c.created_at from public.complaints c
     where c.priority = 'merah' and c.status not in ('selesai', 'ditutup')
       and c.created_at > now() - interval '30 days'
    union all
    select c.id, 'lewat', c.due_at from public.complaints c
     where c.due_at < now() and c.due_at > now() - interval '30 days'
       and c.status not in ('selesai', 'ditutup')
  ), fresh as (
    insert into public.complaint_alerts (complaint_id, kind)
    select d.id, d.kind from due d
     where not exists (select 1 from public.complaint_alerts a where a.complaint_id = d.id and a.kind = d.kind)
     order by d.at
     limit greatest(1, least(p_limit, 100))
    on conflict do nothing
    returning id
  ), retry as (
    update public.complaint_alerts a
       set status = 'menghantar', attempts = a.attempts + 1, last_attempt_at = now(), error = null
     where (a.status = 'gagal' and a.attempts < 3 and a.last_attempt_at < now() - interval '10 minutes')
        or (a.status = 'menghantar' and a.last_attempt_at < now() - interval '15 minutes' and a.attempts < 3)
    returning a.id
  )
  select array_agg(id) into v_ids from (select id from fresh union all select id from retry) x;

  if v_ids is null then
    return;
  end if;

  -- Recipients are worked out now, so a case already closed by retry time is skipped.
  return query
  with r as (
    select a.id, a.complaint_id, c.ref_code, c.category, c.priority, a.kind, c.due_at,
           private.alert_phones(a.kind, c.screened_by) as phones,
           (a.kind = 'segera' and c.status <> 'baru')
             or (a.kind = 'merah' and (c.priority is distinct from 'merah' or c.status in ('selesai', 'ditutup')))
             or (a.kind = 'lewat' and c.status in ('selesai', 'ditutup')) as stale
    from public.complaint_alerts a
    join public.complaints c on c.id = a.complaint_id
    where a.id = any (v_ids)
  ), upd as (
    update public.complaint_alerts a
       set recipients = cardinality(r.phones),
           status = case when r.stale or cardinality(r.phones) = 0 then 'tiada_penerima' else 'menghantar' end,
           error  = case when r.stale then 'Aduan telah dikemas kini sebelum makluman dihantar.' end
      from r where a.id = r.id
    returning a.id
  )
  select r.id, r.complaint_id, r.ref_code, r.category, r.priority, r.kind, r.due_at, r.phones
  from r where not r.stale and cardinality(r.phones) > 0 and exists (select 1 from upd where upd.id = r.id);
end $$;

-- Records the outcome of one alert. p_dry_run marks it 'ujian' (no WhatsApp token set).
create or replace function public.finish_aduan_alert(p_alert_id uuid, p_sent int, p_failed int,
                                                     p_error text default null, p_dry_run boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.complaint_alerts a
     set sent   = greatest(coalesce(p_sent, 0), 0),
         status = case when p_dry_run then 'ujian'
                       when coalesce(p_failed, 0) = 0 and coalesce(p_sent, 0) > 0 then 'dihantar'
                       when coalesce(p_sent, 0) = 0 then 'gagal'
                       else 'sebahagian' end,
         error  = left(p_error, 500),
         last_attempt_at = now()
   where a.id = p_alert_id and a.status = 'menghantar';
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.my_alert_prefs(), public.set_my_whatsapp(text, boolean),
  public.admin_alert_optins() from public, anon;
grant execute on function public.my_alert_prefs(), public.set_my_whatsapp(text, boolean),
  public.admin_alert_optins() to authenticated;

revoke execute on function public.claim_aduan_alerts(int),
  public.finish_aduan_alert(uuid, int, int, text, boolean) from public, anon, authenticated;
revoke execute on function private.alert_phones(text, uuid) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema private to service_role;
    grant execute on function public.claim_aduan_alerts(int),
      public.finish_aduan_alert(uuid, int, int, text, boolean),
      private.alert_phones(text, uuid) to service_role;
  end if;
end $$;

-- Audit opt-in changes without copying the phone number into the log.
create or replace function private.audit_alert_prefs()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (table_name, record_id, action, actor, old_data, new_data)
  values ('admin_alert_prefs', coalesce(new.user_id, old.user_id)::text, tg_op, auth.uid(),
          case when tg_op <> 'INSERT' then jsonb_build_object('enabled', old.enabled, 'has_phone', old.whatsapp_phone is not null) end,
          case when tg_op <> 'DELETE' then jsonb_build_object('enabled', new.enabled, 'has_phone', new.whatsapp_phone is not null) end);
  return null;
end $$;
create trigger audit after insert or update or delete on public.admin_alert_prefs
  for each row execute function private.audit_alert_prefs();

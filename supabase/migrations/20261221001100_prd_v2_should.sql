-- SINERGY PIBG · 1100 · PRD v2 "Should" requirements
--   DON-03 : optional transfer slip with a donation notice (private; Bendahari and YDP only)
--   ADM-06 : two-factor authentication for approvers. Once a user has a verified
--            authenticator, their approver roles (YDP, Bendahari, Superadmin) only
--            count in a session that passed the second factor (aal2).
-- DON-05 (bank statement import) needs no database change: the app suggests matches and
-- the Bendahari confirms each one with match_donation_notice().

-- ---------------------------------------------------------------------------
-- ADM-06: approver roles need the second factor once it is set up
-- ---------------------------------------------------------------------------
create or replace function private.mfa_satisfied()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f
                     where f.user_id = auth.uid() and f.status = 'verified')
$$;

create or replace function public.has_role(variadic wanted text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_users u
    where u.user_id = auth.uid() and u.active
      and (case when private.mfa_satisfied() then u.roles
                else array(select r from unnest(u.roles) r where r not in ('ydp', 'bendahari', 'superadmin'))
           end) && wanted)
$$;

-- For the app: does this session still need the authenticator code?
create or replace function public.my_mfa_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'has_factor', exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'),
    'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'satisfied', private.mfa_satisfied())
$$;
revoke execute on function public.my_mfa_status() from public, anon;
grant execute on function public.my_mfa_status() to authenticated;

-- ---------------------------------------------------------------------------
-- DON-03: transfer slip
-- ---------------------------------------------------------------------------
alter table public.donation_notices add column slip_path text
  check (slip_path ~ '^slip/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$');

-- Anyone may upload a slip, only under slip/<uuid>.<ext>; nobody but Bendahari/YDP can read it.
create policy slip_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'bukti' and name ~ '^slip/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$');

drop policy if exists bukti_read on storage.objects;
create policy bukti_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'bukti' and (
           case when name like 'slip/%'
                then public.has_role('ydp', 'bendahari')
                else public.is_published_document(name)
                     or public.has_role('ydp', 'bendahari', 'setiausaha', 'pic') end));

drop policy if exists bukti_delete on storage.objects;
create policy bukti_delete on storage.objects for delete to authenticated
  using (bucket_id = 'bukti' and (
           case when name like 'slip/%'
                then public.has_role('ydp', 'bendahari')
                else public.has_role('ydp', 'bendahari', 'setiausaha', 'pic')
                     and not public.is_published_document(name) end));

drop function public.submit_donation_notice(text, numeric, date, text, text, text, boolean, text);
create function public.submit_donation_notice(
  p_project_slug text, p_amount numeric, p_paid_date date, p_payment_ref text default null,
  p_name text default null, p_phone text default null, p_is_sponsor boolean default false,
  p_website text default null, p_slip_path text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
  v_no text;
  v_slip text := nullif(trim(p_slip_path), '');
begin
  if coalesce(p_website, '') <> '' then
    return jsonb_build_object('notice_no', 'SBG-' || public.myt_year() || '-00000');
  end if;
  select id into v_project from public.projects where slug = p_project_slug and is_public;
  if v_project is null then raise exception 'Projek tidak dijumpai.'; end if;
  if p_paid_date > (now() at time zone 'Asia/Kuala_Lumpur')::date then
    raise exception 'Tarikh bayaran tidak boleh pada masa hadapan.';
  end if;
  if v_slip is not null then
    if v_slip !~ '^slip/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'bukti' and o.name = v_slip) then
      raise exception 'Slip bayaran tidak dijumpai. Sila muat naik semula.';
    end if;
    if exists (select 1 from public.donation_notices d where d.slip_path = v_slip) then
      raise exception 'Slip ini telah digunakan untuk makluman lain.';
    end if;
  end if;

  insert into public.donation_notices (project_id, amount, paid_date, payment_ref, donor_name, donor_phone,
                                       source_category, slip_path)
  values (v_project, round(p_amount, 2), p_paid_date, nullif(trim(p_payment_ref), ''),
          nullif(trim(p_name), ''), nullif(trim(p_phone), ''),
          case when p_is_sponsor then 'tajaan' else 'derma' end, v_slip)
  returning notice_no into v_no;
  return jsonb_build_object('notice_no', v_no);
end $$;

revoke execute on function public.submit_donation_notice(text, numeric, date, text, text, text, boolean, text, text) from public;
grant execute on function public.submit_donation_notice(text, numeric, date, text, text, text, boolean, text, text)
  to anon, authenticated;

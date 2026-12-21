-- SINERGY PIBG · 1000 · Remaining PRD v2 rules
--   ADU-09 / PRV-04 : every view of an aduan reporter's identity is written to the audit log
--   DSH-05          : public monthly trend of approved collections vs. spending
--   PRV-03          : personal data is removed after its retention period
--                     (schedule it with supabase/retention_schedule.sql)

-- ---------------------------------------------------------------------------
-- ADU-09 / PRV-04: identity is read only through a function that logs the view
-- ---------------------------------------------------------------------------
alter table public.audit_log drop constraint if exists audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check
  check (action in ('INSERT', 'UPDATE', 'DELETE', 'VIEW'));

drop policy if exists cmp_contacts_read on public.complaint_contacts;
revoke select on public.complaint_contacts from authenticated;

create or replace function public.view_complaint_contact(p_complaint_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.complaint_contacts;
begin
  if not public.has_role('aduan_identiti') then
    raise exception 'Identiti pengadu terhad kepada pegawai yang diberi kuasa.';
  end if;
  select * into c from public.complaint_contacts where complaint_id = p_complaint_id;
  insert into public.audit_log (table_name, record_id, action, actor, old_data, new_data)
  values ('complaint_contacts', p_complaint_id::text, 'VIEW', auth.uid(), null,
          jsonb_build_object('ada_identiti', c.complaint_id is not null));
  if c.complaint_id is null then
    return null; -- anonymous aduan
  end if;
  return jsonb_build_object('name', c.name, 'phone', c.phone, 'email', c.email, 'relationship', c.relationship);
end $$;

revoke execute on function public.view_complaint_contact(uuid) from public, anon;
grant execute on function public.view_complaint_contact(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- DSH-05: monthly collections vs. spending (approved only, Malaysia time)
-- Same rules as public_project_summary, so totals reconcile with DSH-01.
-- ---------------------------------------------------------------------------
create or replace view public.public_monthly_summary as
select date_trunc('month', t.txn_date)::date as bulan,
       p.slug as project_slug,
       coalesce(sum(t.amount) filter (where t.txn_type = 'kutipan'), 0) as kutipan,
       coalesce(sum(t.amount) filter (where t.txn_type in ('perbelanjaan', 'bayar_komitmen')), 0) as perbelanjaan
from public.transactions t
join public.projects p on p.id = t.project_id and p.is_public
where t.status = 'diluluskan'
  and t.txn_date >= (date_trunc('month', (now() at time zone 'Asia/Kuala_Lumpur')) - interval '11 months')::date
group by 1, 2;

grant select on public.public_monthly_summary to anon, authenticated;

-- ---------------------------------------------------------------------------
-- PRV-03: retention. Periods follow PRD v2 (subject to AJK decision):
--   aduan contact details : 12 months after the case is closed
--   donor phone numbers   : 24 months after the notice was matched / reviewed
--   order contact details : 12 months after the order is completed or cancelled
-- ---------------------------------------------------------------------------
alter table public.orders alter column customer_name drop not null;
alter table public.orders alter column customer_phone drop not null;

create or replace function private.purge_personal_data()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  n_aduan int; n_donor int; n_order int;
begin
  delete from public.complaint_contacts cc
   using public.complaints c
   where c.id = cc.complaint_id and c.status = 'ditutup'
     and c.updated_at < now() - interval '12 months';
  get diagnostics n_aduan = row_count;

  update public.donation_notices
     set donor_phone = null
   where donor_phone is not null and status <> 'baru'
     and reviewed_at < now() - interval '24 months';
  get diagnostics n_donor = row_count;

  update public.orders
     set customer_name = null, customer_phone = null
   where (customer_name is not null or customer_phone is not null)
     and status in ('selesai', 'dibatalkan')
     and updated_at < now() - interval '12 months';
  get diagnostics n_order = row_count;

  return jsonb_build_object('aduan_contacts', n_aduan, 'donor_phones', n_donor, 'order_contacts', n_order);
end $$;

revoke execute on function private.purge_personal_data() from public, anon, authenticated;

-- SINERGY PIBG · 0300 · Server functions (called by the app with supabase.rpc)
--
-- All are SECURITY DEFINER with an empty search_path and check the caller's role
-- themselves. Names and parameter names match the existing frontend.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fund position (BR-02): baki = kutipan − perbelanjaan − komitmen belum dibayar
-- ---------------------------------------------------------------------------
create or replace function private.fund(p_project uuid, p_phase uuid default null)
returns table (kutipan numeric, komitmen numeric, perbelanjaan numeric, baki numeric)
language sql stable security definer set search_path = '' as $$
  with t as (
    select txn_type, amount from public.transactions
    where status = 'diluluskan' and project_id = p_project
      and (p_phase is null or phase_id = p_phase)
  ), s as (
    select
      coalesce(sum(amount) filter (where txn_type = 'kutipan'), 0) as kutipan,
      coalesce(sum(amount) filter (where txn_type = 'komitmen'), 0)
        - coalesce(sum(amount) filter (where txn_type = 'bayar_komitmen'), 0) as komitmen,
      coalesce(sum(amount) filter (where txn_type in ('perbelanjaan', 'bayar_komitmen')), 0) as perbelanjaan
    from t
  )
  select kutipan, komitmen, perbelanjaan, kutipan - perbelanjaan - komitmen from s
$$;
-- The private schema is not exposed by the API, but public views call this
-- function with the caller's rights, so the roles need to be able to execute it.
grant usage on schema private to anon, authenticated;
revoke execute on function private.fund(uuid, uuid) from public;
grant execute on function private.fund(uuid, uuid) to anon, authenticated;

create or replace function public.fund_position(p_project uuid, p_phase uuid default null)
returns table (kutipan numeric, komitmen numeric, perbelanjaan numeric, baki numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Anda tiada kebenaran untuk tindakan ini.'; end if;
  return query select * from private.fund(p_project, p_phase);
end $$;

-- ---------------------------------------------------------------------------
-- Profile
-- ---------------------------------------------------------------------------
create or replace function public.my_profile()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id', u.user_id, 'full_name', u.full_name, 'email', u.email, 'roles', u.roles)
  from public.admin_users u where u.user_id = auth.uid() and u.active
$$;

-- ---------------------------------------------------------------------------
-- Transactions: submit, review (two-person approval), void
-- ---------------------------------------------------------------------------
create or replace function public.submit_transaction(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.transactions set status = 'menunggu', submitted_at = now()
  where id = p_id and created_by = auth.uid() and status = 'draf';
  if not found then raise exception 'Rekod tidak dijumpai atau bukan draf anda.'; end if;
end $$;

create or replace function public.review_transaction(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.transactions;
  f record;
begin
  if not public.has_role('ydp', 'bendahari') then
    raise exception 'Hanya YDP atau Bendahari boleh meluluskan rekod.';
  end if;

  select * into t from public.transactions where id = p_id for update;
  if not found or t.status <> 'menunggu' then
    raise exception 'Rekod tidak menunggu kelulusan.';
  end if;
  if t.created_by = auth.uid() then
    raise exception 'Semakan berganda: anda tidak boleh meluluskan rekod yang anda sendiri masukkan.';
  end if;
  if not p_approve and coalesce(trim(p_note), '') = '' then
    raise exception 'Nyatakan sebab penolakan.';
  end if;

  if p_approve then
    -- Serialise approvals per project so two approvals cannot overspend together.
    perform 1 from public.projects where id = t.project_id for update;
    select * into f from private.fund(t.project_id, t.phase_id);
    if t.txn_type in ('komitmen', 'perbelanjaan') and t.amount > f.baki then
      raise exception 'Amaun (RM%) melebihi baki tersedia (RM%). Dana projek/fasa lain tidak digunakan secara automatik.',
        t.amount, f.baki;
    end if;
    if t.txn_type = 'bayar_komitmen' and t.amount > f.komitmen then
      raise exception 'Amaun melebihi komitmen belum dibayar.';
    end if;
  end if;

  update public.transactions
  set status = case when p_approve then 'diluluskan' else 'ditolak' end,
      reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(trim(p_note), '')
  where id = p_id;
end $$;

create or replace function public.void_transaction(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('ydp', 'bendahari') then
    raise exception 'Hanya YDP atau Bendahari boleh membatalkan rekod.';
  end if;
  if length(coalesce(trim(p_reason), '')) < 5 then
    raise exception 'Nyatakan sebab pembatalan.';
  end if;
  update public.transactions
  set status = 'dibatalkan', voided_by = auth.uid(), voided_at = now(), void_reason = trim(p_reason)
  where id = p_id and status = 'diluluskan';
  if not found then raise exception 'Hanya rekod diluluskan boleh dibatalkan.'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Documents: publish / withdraw (BR-06: bank statements never public)
-- ---------------------------------------------------------------------------
create or replace function public.set_document_public(p_id uuid, p_public boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.documents;
begin
  if not public.has_role('ydp', 'bendahari', 'setiausaha') then
    raise exception 'Anda tiada kebenaran untuk menerbitkan dokumen.';
  end if;
  select * into d from public.documents where id = p_id for update;
  if not found then raise exception 'Dokumen tidak dijumpai.'; end if;
  if d.doc_type = 'penyata_bank' and p_public then
    raise exception 'Penyata bank tidak boleh diterbitkan terus.';
  end if;
  update public.documents
  set is_public = p_public,
      published_by = case when p_public then auth.uid() end,
      published_at = case when p_public then now() end
  where id = p_id;
end $$;

-- ---------------------------------------------------------------------------
-- Complaints (aduan): submit and check status without login
-- ---------------------------------------------------------------------------
create or replace function public.submit_complaint(
  p_category text, p_description text, p_location text default null,
  p_incident_date date default null, p_urgent boolean default false,
  p_anonymous boolean default true, p_name text default null, p_phone text default null,
  p_email text default null, p_relationship text default null, p_website text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ref text := 'ADN-' || public.random_code(6);
  v_token text := public.random_code(10);
  v_id uuid;
begin
  -- Honeypot field: bots fill it, people never see it. Pretend success.
  if coalesce(p_website, '') <> '' then
    return jsonb_build_object('ref', v_ref, 'token', v_token);
  end if;
  if not coalesce((select (value ->> 'dibuka')::boolean from public.settings where key = 'aduan'), false) then
    raise exception 'Saluran aduan ditutup buat sementara.';
  end if;

  insert into public.complaints (ref_code, access_hash, category, description, location, incident_date, urgent_flag)
  values (v_ref, public.hash_token(v_token), p_category, trim(p_description),
          nullif(trim(p_location), ''), p_incident_date, coalesce(p_urgent, false))
  returning id into v_id;

  if not coalesce(p_anonymous, true) then
    insert into public.complaint_contacts (complaint_id, name, phone, email, relationship)
    values (v_id, nullif(trim(p_name), ''), nullif(trim(p_phone), ''), nullif(lower(trim(p_email)), ''), p_relationship);
  end if;

  return jsonb_build_object('ref', v_ref, 'token', v_token);
end $$;

create or replace function public.complaint_status(p_ref text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.complaints;
begin
  select * into c from public.complaints
  where ref_code = upper(trim(p_ref)) and access_hash = public.hash_token(p_token);
  if not found then raise exception 'Rujukan atau kod semakan tidak sah.'; end if;
  return jsonb_build_object('ref', c.ref_code, 'status', c.status, 'kemas_kini', c.public_update,
                            'diterima', c.created_at, 'dikemas_kini', c.updated_at);
end $$;

-- ---------------------------------------------------------------------------
-- Donation notices
-- ---------------------------------------------------------------------------
create or replace function public.submit_donation_notice(
  p_project_slug text, p_amount numeric, p_paid_date date, p_payment_ref text default null,
  p_name text default null, p_phone text default null, p_is_sponsor boolean default false,
  p_website text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
  v_no text;
begin
  if coalesce(p_website, '') <> '' then
    return jsonb_build_object('notice_no', 'SBG-' || public.myt_year() || '-00000');
  end if;
  select id into v_project from public.projects where slug = p_project_slug and is_public;
  if v_project is null then raise exception 'Projek tidak dijumpai.'; end if;
  if p_paid_date > (now() at time zone 'Asia/Kuala_Lumpur')::date then
    raise exception 'Tarikh bayaran tidak boleh pada masa hadapan.';
  end if;

  insert into public.donation_notices (project_id, amount, paid_date, payment_ref, donor_name, donor_phone, source_category)
  values (v_project, round(p_amount, 2), p_paid_date, nullif(trim(p_payment_ref), ''),
          nullif(trim(p_name), ''), nullif(trim(p_phone), ''),
          case when p_is_sponsor then 'tajaan' else 'derma' end)
  returning notice_no into v_no;
  return jsonb_build_object('notice_no', v_no);
end $$;

create or replace function public.match_donation_notice(p_id uuid, p_phase uuid default null, p_bank_ref text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  n public.donation_notices;
  v_txn uuid;
begin
  if not public.has_role('bendahari', 'ydp') then
    raise exception 'Hanya Bendahari atau YDP boleh memadankan notis.';
  end if;
  if coalesce(trim(p_bank_ref), '') = '' then
    raise exception 'Masukkan rujukan penyata bank.';
  end if;
  select * into n from public.donation_notices where id = p_id for update;
  if not found or n.status <> 'baru' then raise exception 'Notis telah diproses.'; end if;

  insert into public.transactions (project_id, phase_id, txn_type, source_category, amount, txn_date,
                                   public_note, bank_ref, internal_note, status, created_by, submitted_at)
  values (n.project_id, p_phase, 'kutipan', n.source_category, n.amount, n.paid_date,
          'Sumbangan disahkan dengan penyata bank', trim(p_bank_ref), 'Daripada notis ' || n.notice_no,
          'menunggu', auth.uid(), now())
  returning id into v_txn;

  update public.donation_notices
  set status = 'dipadankan', transaction_id = v_txn, phase_id = p_phase,
      reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_id;
  return v_txn;
end $$;

-- ---------------------------------------------------------------------------
-- Shop
-- ---------------------------------------------------------------------------
create or replace function public.place_order(
  p_items jsonb, p_name text, p_phone text, p_fulfilment text,
  p_student_note text default null, p_notes text default null, p_website text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_token text := public.random_code(8);
  v_order uuid;
  v_no text;
  v_total numeric(12,2) := 0;
  v_cost numeric(12,2) := 0;
  item jsonb;
  v_qty int;
  pr public.products;
begin
  if coalesce(p_website, '') <> '' then
    return jsonb_build_object('order_no', 'KDP-' || public.myt_year() || '-0000', 'token', v_token, 'total', 0);
  end if;
  if not coalesce((select (value ->> 'dibuka')::boolean from public.settings where key = 'kedai'), false) then
    raise exception 'Kedai PIBG ditutup buat sementara.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 20 then
    raise exception 'Troli tidak sah.';
  end if;

  insert into public.orders (access_hash, customer_name, customer_phone, fulfilment, student_note, notes, total)
  values (public.hash_token(v_token), trim(p_name), trim(p_phone), p_fulfilment,
          nullif(trim(p_student_note), ''), nullif(trim(p_notes), ''), 0)
  returning id, order_no into v_order, v_no;

  for item in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item -> 'qty') <> 'number' or (item ->> 'qty')::numeric <> trunc((item ->> 'qty')::numeric) then
      raise exception 'Kuantiti tidak sah.';
    end if;
    v_qty := (item ->> 'qty')::int;
    select * into pr from public.products where id = (item ->> 'product_id')::uuid and active for update;
    if not found then raise exception 'Produk tidak dijumpai.'; end if;
    if v_qty < 1 or v_qty > pr.max_per_order then
      raise exception 'Kuantiti % mesti antara 1 dan %.', pr.name, pr.max_per_order;
    end if;
    if pr.stock < v_qty then
      raise exception 'Stok % tidak mencukupi (baki %).', pr.name, pr.stock;
    end if;
    update public.products set stock = stock - v_qty where id = pr.id;
    insert into public.order_items (order_id, product_id, name, unit_price, unit_cost, qty)
    values (v_order, pr.id, pr.name, pr.price, pr.unit_cost, v_qty);
    v_total := v_total + pr.price * v_qty;
    v_cost := v_cost + pr.unit_cost * v_qty;
  end loop;

  update public.orders set total = v_total, cost_total = v_cost where id = v_order;
  return jsonb_build_object('order_no', v_no, 'token', v_token, 'total', v_total);
end $$;

create or replace function public.order_status(p_order_no text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders
  where order_no = upper(trim(p_order_no)) and access_hash = public.hash_token(p_token);
  if not found then raise exception 'No. pesanan atau kod semakan tidak sah.'; end if;
  return jsonb_build_object(
    'order_no', o.order_no, 'status', o.status, 'total', o.total, 'dibuat', o.created_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'unit_price', i.unit_price))
                       from public.order_items i where i.order_id = o.id), '[]'::jsonb));
end $$;

create or replace function public.submit_order_payment(p_order_no text, p_token text, p_payment_ref text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(trim(p_payment_ref), '') = '' then raise exception 'Masukkan rujukan bayaran.'; end if;
  update public.orders set payment_ref = trim(p_payment_ref), status = 'bayaran_dihantar'
  where order_no = upper(trim(p_order_no)) and access_hash = public.hash_token(p_token)
    and status in ('menunggu_bayaran', 'bayaran_dihantar');
  if not found then raise exception 'No. pesanan atau kod semakan tidak sah.'; end if;
end $$;

create or replace function public.confirm_order_payment(p_order uuid, p_bank_ref text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  v_project uuid;
  v_txn uuid;
begin
  if not public.has_role('kedai', 'bendahari') then
    raise exception 'Anda tiada kebenaran untuk tindakan ini.';
  end if;
  if coalesce(trim(p_bank_ref), '') = '' then raise exception 'Masukkan rujukan penyata bank.'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found or o.status not in ('menunggu_bayaran', 'bayaran_dihantar') then
    raise exception 'Pesanan ini tidak menunggu bayaran.';
  end if;
  -- Target fund is a setting (PRD SHP-03), default dana-kecemerlangan.
  select id into v_project from public.projects
  where slug = coalesce((select value ->> 'projek_dana' from public.settings where key = 'kedai'), 'dana-kecemerlangan');
  if v_project is null then raise exception 'Projek dana kedai belum ditetapkan dalam tetapan.'; end if;

  insert into public.transactions (project_id, txn_type, source_category, amount, txn_date, public_note,
                                   bank_ref, internal_note, status, created_by, submitted_at)
  values (v_project, 'kutipan', 'jualan_produk', o.total, (now() at time zone 'Asia/Kuala_Lumpur')::date,
          'Jualan Kedai PIBG', trim(p_bank_ref), 'Pesanan ' || o.order_no, 'menunggu', auth.uid(), now())
  returning id into v_txn;

  update public.orders set status = 'dibayar', paid_at = now(), paid_confirmed_by = auth.uid(), transaction_id = v_txn
  where id = p_order;
  return v_txn;
end $$;

create or replace function public.set_order_status(p_order uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if not public.has_role('kedai', 'bendahari') then
    raise exception 'Anda tiada kebenaran untuk tindakan ini.';
  end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Pesanan tidak dijumpai.'; end if;

  if not ((o.status in ('menunggu_bayaran', 'bayaran_dihantar') and p_status = 'dibatalkan')
       or (o.status = 'dibayar' and p_status = 'sedia')
       or (o.status in ('dibayar', 'sedia') and p_status = 'selesai')) then
    raise exception 'Perubahan status tidak dibenarkan.';
  end if;

  if p_status = 'dibatalkan' then
    update public.products p set stock = p.stock + i.qty
    from public.order_items i where i.order_id = o.id and p.id = i.product_id;
  end if;
  update public.orders set status = p_status where id = p_order;
end $$;

-- ---------------------------------------------------------------------------
-- Admin users: the person must first be invited in Supabase Auth
-- ---------------------------------------------------------------------------
create or replace function public.grant_admin(p_email text, p_full_name text, p_roles text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not public.has_role('superadmin') then
    raise exception 'Hanya superadmin boleh mengurus pengguna.';
  end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'E-mel belum berdaftar. Jemput pengguna dahulu di Supabase (Authentication > Users > Invite).';
  end if;
  insert into public.admin_users (user_id, full_name, email, roles, active)
  values (v_user, trim(p_full_name), lower(trim(p_email)), p_roles, true)
  on conflict (user_id) do update set full_name = excluded.full_name, roles = excluded.roles, active = true;
end $$;

-- ---------------------------------------------------------------------------
-- Execute permissions: public forms for anon; everything else signed-in only
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.submit_complaint(text, text, text, date, boolean, boolean, text, text, text, text, text),
  public.complaint_status(text, text),
  public.submit_donation_notice(text, numeric, date, text, text, text, boolean, text),
  public.place_order(jsonb, text, text, text, text, text, text),
  public.order_status(text, text),
  public.submit_order_payment(text, text, text),
  public.my_profile()
to anon;
grant execute on all functions in schema public to authenticated;
-- Helpers used inside RLS policies and triggers must stay callable.
grant execute on function public.has_role(text[]), public.is_admin(), public.is_api_call() to anon;

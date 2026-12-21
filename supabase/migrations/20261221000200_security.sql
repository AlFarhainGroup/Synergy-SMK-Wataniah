-- SINERGY PIBG · 0200 · Roles, write guards and row-level security
--
-- Principle: the browser is never trusted. Every permission in PRD v2 section 5.3
-- is enforced here. Direct table writes from the API (roles anon/authenticated)
-- pass through guard triggers; privileged state changes (approve, void, publish,
-- confirm payment...) only happen inside SECURITY DEFINER functions (0300).

-- ---------------------------------------------------------------------------
-- Role helpers
-- ---------------------------------------------------------------------------
create or replace function public.has_role(variadic wanted text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_users u
    where u.user_id = auth.uid() and u.active and u.roles && wanted)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users u where u.user_id = auth.uid() and u.active)
$$;

-- True when the statement comes straight from the API rather than from one of
-- our SECURITY DEFINER functions (which run as the function owner).
create or replace function public.is_api_call()
returns boolean language sql stable set search_path = '' as $$
  select current_user in ('anon', 'authenticated')
$$;

-- ---------------------------------------------------------------------------
-- Guard: transactions
-- ---------------------------------------------------------------------------
create or replace function public.guard_transactions()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not public.is_api_call() then
    return coalesce(new, old);
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draf', 'menunggu') then
      raise exception 'Rekod baharu mestilah draf atau dihantar untuk kelulusan.';
    end if;
    new.ref_no       := 'TX-' || public.myt_year() || '-' || lpad(nextval('public.txn_ref_seq')::text, 6, '0');
    new.created_by   := auth.uid();
    new.created_at   := now();
    new.submitted_at := case when new.status = 'menunggu' then now() end;
    new.reviewed_by := null; new.reviewed_at := null; new.review_note := null;
    new.voided_by   := null; new.voided_at   := null; new.void_reason := null;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.status not in ('draf', 'menunggu') then
      raise exception 'Rekod yang telah disemak tidak boleh diubah. Batalkan dan rekod semula jika perlu.';
    end if;
    if new.status not in (old.status, 'draf') then
      raise exception 'Status hanya boleh diubah melalui proses kelulusan.';
    end if;
    if new.id <> old.id or new.ref_no <> old.ref_no or new.created_by <> old.created_by
       or new.created_at <> old.created_at or new.project_id <> old.project_id
       or new.txn_type <> old.txn_type
       or new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at
       or new.voided_by is distinct from old.voided_by or new.voided_at is distinct from old.voided_at then
      raise exception 'Medan ini tidak boleh diubah.';
    end if;
    if new.status = 'draf' then new.submitted_at := null; end if;
    return new;
  end if;

  -- DELETE
  if old.status <> 'draf' then
    raise exception 'Hanya draf boleh dipadam.';
  end if;
  return old;
end $$;

create trigger guard_transactions before insert or update or delete on public.transactions
  for each row execute function public.guard_transactions();

-- ---------------------------------------------------------------------------
-- Guard: project and phase budgets (YDP / Bendahari only)
-- ---------------------------------------------------------------------------
create or replace function public.guard_budget()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not public.is_api_call() or public.has_role('ydp', 'bendahari') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.budget <> 0 then
      raise exception 'Hanya YDP atau Bendahari boleh menetapkan bajet.';
    end if;
  elsif new.budget <> old.budget then
    raise exception 'Hanya YDP atau Bendahari boleh menetapkan bajet.';
  end if;

  if tg_table_name = 'projects' then
    if (tg_op = 'INSERT' and new.budget_status <> 'anggaran')
       or (tg_op = 'UPDATE' and new.budget_status <> old.budget_status) then
      raise exception 'Hanya YDP atau Bendahari boleh meluluskan bajet.';
    end if;
  else -- project_phases
    if (new.progress_verified and (tg_op = 'INSERT' or not old.progress_verified))
       or (new.status = 'disahkan_siap' and (tg_op = 'INSERT' or old.status <> 'disahkan_siap')) then
      raise exception 'Hanya YDP atau Bendahari boleh mengesahkan kemajuan atau siap.';
    end if;
  end if;
  return new;
end $$;

create trigger guard_budget before insert or update on public.projects
  for each row execute function public.guard_budget();
create trigger guard_budget before insert or update on public.project_phases
  for each row execute function public.guard_budget();

-- ---------------------------------------------------------------------------
-- Guard: documents (publishing only through set_document_public)
-- ---------------------------------------------------------------------------
create or replace function public.guard_documents()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_api_call() then
    new.uploaded_by := auth.uid();
    new.is_public := false;
    new.published_by := null;
    new.published_at := null;
    new.created_at := now();
  end if;
  return new;
end $$;

create trigger guard_documents before insert on public.documents
  for each row execute function public.guard_documents();

-- ---------------------------------------------------------------------------
-- Guard: complaints (screening sets the due time)
-- ---------------------------------------------------------------------------
create or replace function public.guard_complaints()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_api_call() then
    if new.ref_code <> old.ref_code or new.access_hash <> old.access_hash
       or new.description <> old.description or new.created_at <> old.created_at then
      raise exception 'Medan ini tidak boleh diubah.';
    end if;
  end if;

  if new.priority is distinct from old.priority and new.priority is not null then
    new.due_at := now() + case new.priority
                            when 'merah'  then interval '2 hours'
                            when 'kuning' then interval '24 hours'
                            else interval '168 hours' end;
    new.screened_by := auth.uid();
    new.screened_at := now();
    if new.status = 'baru' then new.status := 'disaring'; end if;
  end if;
  return new;
end $$;

create trigger guard_complaints before update on public.complaints
  for each row execute function public.guard_complaints();

create or replace function public.guard_complaint_actions()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_api_call() then
    new.action_by := auth.uid();
    new.created_at := now();
  end if;
  return new;
end $$;

create trigger guard_complaint_actions before insert on public.complaint_actions
  for each row execute function public.guard_complaint_actions();

-- ---------------------------------------------------------------------------
-- Guard: donation notices (direct update = mark not found / duplicate only)
-- ---------------------------------------------------------------------------
create or replace function public.guard_donation_notices()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_api_call() then
    if old.status <> 'baru' then
      raise exception 'Notis telah diproses.';
    end if;
    if new.status not in ('tidak_dijumpai', 'pendua') then
      raise exception 'Gunakan fungsi padanan untuk memadankan notis.';
    end if;
    if (to_jsonb(new) - array['status','reviewed_by','reviewed_at'])
       <> (to_jsonb(old) - array['status','reviewed_by','reviewed_at']) then
      raise exception 'Medan ini tidak boleh diubah.';
    end if;
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end $$;

create trigger guard_donation_notices before update on public.donation_notices
  for each row execute function public.guard_donation_notices();

-- ---------------------------------------------------------------------------
-- Guard: settings and admin users
-- ---------------------------------------------------------------------------
create or replace function public.guard_settings()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_api_call() then
    if new.key <> old.key or new.is_public <> old.is_public then
      raise exception 'Medan ini tidak boleh diubah.';
    end if;
    -- Only an approver can mark payment details as verified.
    if new.key = 'bayaran'
       and coalesce((new.value ->> 'disahkan')::boolean, false)
       and not public.has_role('bendahari', 'ydp') then
      raise exception 'Hanya Bendahari atau YDP boleh mengesahkan saluran bayaran.';
    end if;
    new.updated_by := auth.uid();
  end if;
  return new;
end $$;

create trigger guard_settings before update on public.settings
  for each row execute function public.guard_settings();

create or replace function public.guard_admin_users()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_api_call() then
    if new.user_id <> old.user_id or new.email <> old.email then
      raise exception 'Medan ini tidak boleh diubah.';
    end if;
  end if;
  -- Never leave the system without an active superadmin.
  if (old.active and 'superadmin' = any (old.roles))
     and not (new.active and 'superadmin' = any (new.roles))
     and not exists (select 1 from public.admin_users u
                     where u.user_id <> old.user_id and u.active and 'superadmin' = any (u.roles)) then
    raise exception 'Mesti ada sekurang-kurangnya seorang superadmin aktif.';
  end if;
  return new;
end $$;

create trigger guard_admin_users before update on public.admin_users
  for each row execute function public.guard_admin_users();

-- ---------------------------------------------------------------------------
-- Grants: anon gets no direct table access (public pages use views, 0400).
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select on public.tasks to anon;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.settings           enable row level security;
alter table public.admin_users        enable row level security;
alter table public.projects           enable row level security;
alter table public.project_phases     enable row level security;
alter table public.transactions       enable row level security;
alter table public.documents          enable row level security;
alter table public.tasks              enable row level security;
alter table public.complaints         enable row level security;
alter table public.complaint_contacts enable row level security;
alter table public.complaint_actions  enable row level security;
alter table public.donation_notices   enable row level security;
alter table public.products           enable row level security;
alter table public.orders             enable row level security;
alter table public.order_items        enable row level security;

-- settings: public keys readable by anyone through the API; edits by key owner roles
create policy settings_read on public.settings for select to anon, authenticated
  using (is_public or (select public.is_admin()));
grant select on public.settings to anon;
create policy settings_update on public.settings for update to authenticated
  using (case key
           when 'bayaran' then (select public.has_role('bendahari', 'ydp'))
           when 'kedai'   then (select public.has_role('kedai', 'bendahari', 'ydp'))
           else (select public.has_role('superadmin', 'ydp', 'setiausaha'))
         end);

-- admin_users: every admin can see names (for display); superadmin manages
create policy admin_users_read on public.admin_users for select to authenticated
  using ((select public.is_admin()));
create policy admin_users_update on public.admin_users for update to authenticated
  using ((select public.has_role('superadmin')));

-- projects and phases
create policy projects_read on public.projects for select to authenticated
  using ((select public.is_admin()));
create policy projects_insert on public.projects for insert to authenticated
  with check ((select public.has_role('ydp', 'setiausaha', 'bendahari', 'pic')));
create policy projects_update on public.projects for update to authenticated
  using ((select public.has_role('ydp', 'setiausaha', 'bendahari', 'pic')));

create policy phases_read on public.project_phases for select to authenticated
  using ((select public.is_admin()));
create policy phases_insert on public.project_phases for insert to authenticated
  with check ((select public.has_role('ydp', 'setiausaha', 'bendahari', 'pic')));
create policy phases_update on public.project_phases for update to authenticated
  using ((select public.has_role('ydp', 'setiausaha', 'bendahari', 'pic')));

-- transactions: finance roles read; creators edit their own draft/pending records
create policy txn_read on public.transactions for select to authenticated
  using ((select public.has_role('ydp', 'bendahari', 'pic')));
create policy txn_insert on public.transactions for insert to authenticated
  with check ((select public.has_role('ydp', 'bendahari', 'pic')));
create policy txn_update on public.transactions for update to authenticated
  using (created_by = (select auth.uid()) and (select public.has_role('ydp', 'bendahari', 'pic')));
create policy txn_delete on public.transactions for delete to authenticated
  using (created_by = (select auth.uid()) and status = 'draf');

-- documents
create policy docs_read on public.documents for select to authenticated
  using ((select public.has_role('ydp', 'bendahari', 'setiausaha', 'pic')));
create policy docs_insert on public.documents for insert to authenticated
  with check ((select public.has_role('ydp', 'bendahari', 'setiausaha', 'pic')));
create policy docs_delete on public.documents for delete to authenticated
  using ((uploaded_by = (select auth.uid()) and not is_public) or (select public.has_role('ydp', 'bendahari')));

-- tasks: public tasks are readable by everyone
create policy tasks_read on public.tasks for select to anon, authenticated
  using (is_public or (select public.is_admin()));
create policy tasks_write on public.tasks for all to authenticated
  using ((select public.has_role('ydp', 'setiausaha', 'pic')))
  with check ((select public.has_role('ydp', 'setiausaha', 'pic')));

-- complaints: screeners, YDP and Pengetua read; screeners and YDP update
create policy cmp_read on public.complaints for select to authenticated
  using ((select public.has_role('aduan_penyaring', 'ydp', 'pengetua')));
create policy cmp_update on public.complaints for update to authenticated
  using ((select public.has_role('aduan_penyaring', 'ydp')));

create policy cmp_contacts_read on public.complaint_contacts for select to authenticated
  using ((select public.has_role('aduan_identiti')));

create policy cmp_actions_read on public.complaint_actions for select to authenticated
  using ((select public.has_role('aduan_penyaring', 'ydp', 'pengetua')));
create policy cmp_actions_insert on public.complaint_actions for insert to authenticated
  with check ((select public.has_role('aduan_penyaring', 'ydp')));

-- donation notices
create policy notices_read on public.donation_notices for select to authenticated
  using ((select public.has_role('ydp', 'bendahari')));
create policy notices_update on public.donation_notices for update to authenticated
  using ((select public.has_role('ydp', 'bendahari')));

-- shop
create policy products_read on public.products for select to authenticated
  using ((select public.is_admin()));
create policy products_write on public.products for all to authenticated
  using ((select public.has_role('kedai')))
  with check ((select public.has_role('kedai')));

create policy orders_read on public.orders for select to authenticated
  using ((select public.has_role('kedai', 'bendahari')));
create policy order_items_read on public.order_items for select to authenticated
  using ((select public.has_role('kedai', 'bendahari')));

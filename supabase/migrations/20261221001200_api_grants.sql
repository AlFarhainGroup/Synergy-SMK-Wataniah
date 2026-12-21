-- Table privileges for signed-in users (authenticated) and server code (service_role).
--
-- Earlier migrations assumed Supabase's old default, where every new table in "public" was
-- automatically granted to the API roles. Newer projects have that turned off, so signed-in
-- admins got "permission denied for table settings" (and the same for every other table).
-- Visitors (anon) were not affected: all their access is granted explicitly.
--
-- Grants are given on base tables only, never on views: a simple view is updatable, and the
-- public_* views run with their owner's rights, so a write grant on a view could bypass RLS.
-- Row-level security is enabled on every table, so the policies still decide which rows each
-- role may read or change; a grant only lets the request reach those policies.
--
-- New tables in later migrations must grant their own privileges.

grant usage on schema public to authenticated, service_role;

do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t.relname);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant all on public.%I to service_role', t.relname);
    end if;
  end loop;
  -- Fail loudly if a table was ever created without row-level security.
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity) then
    raise exception 'A table in public has no row-level security; refusing to grant access.';
  end if;
end $$;

grant usage, select on all sequences in schema public to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on all sequences in schema public to service_role;
  end if;
end $$;

-- Keep the deliberate restrictions from earlier migrations.
revoke insert, update, delete, truncate on public.audit_log from authenticated;          -- 0500: insert-only via trigger
revoke insert, update, delete, truncate on public.admin_alert_prefs from authenticated;  -- 0900: changed via set_my_whatsapp()
revoke insert, update, delete, truncate on public.complaint_alerts from authenticated;   -- 0900: written by the alert function
revoke select on public.complaint_contacts from authenticated;                           -- 1000: read via view_complaint_contact() (logged)

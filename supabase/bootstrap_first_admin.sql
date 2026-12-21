-- SINERGY PIBG · Create the first superadmin
--
-- Run ONCE in the Supabase SQL Editor, AFTER:
--   1. all migrations and seed.sql have been run, and
--   2. you have invited yourself (Authentication > Users > Invite user) and
--      set your password from the invitation email.
--
-- Replace the e-mail and name below, then run.

insert into public.admin_users (user_id, full_name, email, roles)
select id, 'NAMA PENUH ANDA', lower(email), array['superadmin']
from auth.users
where lower(email) = lower('emel.anda@contoh.com')
on conflict (user_id) do update set roles = excluded.roles, active = true;

-- Check: should return one row.
select user_id, full_name, email, roles, active from public.admin_users;

-- ---------------------------------------------------------------------------
-- Optional: give other AJK members their roles from the SQL Editor
-- (until the app's "Pengguna & peranan" screen is connected).
-- Invite each person first, then run one statement per person.
-- Roles: superadmin, ydp, bendahari, setiausaha, pic, pengetua,
--        aduan_penyaring, aduan_identiti, kedai
-- ---------------------------------------------------------------------------
-- insert into public.admin_users (user_id, full_name, email, roles)
-- select id, 'Nama Bendahari', lower(email), array['bendahari']
-- from auth.users where lower(email) = lower('bendahari@contoh.com')
-- on conflict (user_id) do update set roles = excluded.roles, active = true;

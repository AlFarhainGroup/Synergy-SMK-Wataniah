-- Pengumuman: event posters, seminars and meeting schedules, managed by superadmin too.
--
-- 1. Two new categories: 'poster' (event poster) and 'seminar' (seminar / workshop / briefing).
--    'mesyuarat' (meeting schedule) and 'program' already exist.
-- 2. Superadmin may add, edit and delete announcements, as YDP and Setiausaha already can.
-- 3. The public bucket "awam" accepts PDF (the announcement form offers a PDF programme or
--    agenda, which the bucket refused) and files up to 5 MB (posters are often 2-5 MB).

do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.announcements'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%category%' loop
    execute format('alter table public.announcements drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.announcements add constraint announcements_category_check
  check (category in ('makluman', 'mesyuarat', 'program', 'seminar', 'poster', 'bajet', 'sumbangan'));

drop policy if exists ann_write on public.announcements;
create policy ann_write on public.announcements for all to authenticated
  using ((select public.has_role('superadmin', 'setiausaha', 'ydp')))
  with check ((select public.has_role('superadmin', 'setiausaha', 'ydp')));

update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'application/pdf']
 where id = 'awam';

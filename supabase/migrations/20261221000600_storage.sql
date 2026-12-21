-- SINERGY PIBG · 0600 · File storage buckets and policies
--   bukti : evidence and documents (PRIVATE; published files readable via signed URL)
--   kedai : product photos (public)
--   awam  : public site assets such as the DuitNow QR (public)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('bukti', 'bukti', false, 10485760,
     array['application/pdf','image/jpeg','image/png','image/webp',
           'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
           'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  ('kedai', 'kedai', true, 2097152, array['image/jpeg','image/png','image/webp']),
  ('awam',  'awam',  true, 2097152, array['image/jpeg','image/png','image/webp','image/svg+xml'])
on conflict (id) do nothing;

create or replace function public.is_published_document(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d
                 where d.storage_path = p_path and d.is_public and d.doc_type <> 'penyata_bank')
$$;
grant execute on function public.is_published_document(text) to anon, authenticated;

-- bukti (private)
create policy bukti_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'bukti' and (
           public.is_published_document(name)
           or public.has_role('ydp', 'bendahari', 'setiausaha', 'pic')));
create policy bukti_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti' and public.has_role('ydp', 'bendahari', 'setiausaha', 'pic'));
create policy bukti_delete on storage.objects for delete to authenticated
  using (bucket_id = 'bukti' and public.has_role('ydp', 'bendahari', 'setiausaha', 'pic')
         and not public.is_published_document(name));

-- kedai (public read is automatic for public buckets)
create policy kedai_write on storage.objects for insert to authenticated
  with check (bucket_id = 'kedai' and public.has_role('kedai'));
create policy kedai_update on storage.objects for update to authenticated
  using (bucket_id = 'kedai' and public.has_role('kedai'));
create policy kedai_delete on storage.objects for delete to authenticated
  using (bucket_id = 'kedai' and public.has_role('kedai'));

-- awam
create policy awam_write on storage.objects for insert to authenticated
  with check (bucket_id = 'awam' and public.has_role('superadmin', 'ydp', 'setiausaha', 'bendahari'));
create policy awam_update on storage.objects for update to authenticated
  using (bucket_id = 'awam' and public.has_role('superadmin', 'ydp', 'setiausaha', 'bendahari'));
create policy awam_delete on storage.objects for delete to authenticated
  using (bucket_id = 'awam' and public.has_role('superadmin', 'ydp', 'setiausaha', 'bendahari'));

-- Una foto privada por perfil activo, en <auth.uid()>/avatar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 5242880, array['image/jpeg','image/png','image/webp']);

create policy profile_photo_read on storage.objects for select to authenticated
using (bucket_id = 'profile-photos' and name = (select auth.uid())::text || '/avatar' and (select private.is_active()));

create policy profile_photo_upload on storage.objects for insert to authenticated
with check (bucket_id = 'profile-photos' and name = (select auth.uid())::text || '/avatar' and (select private.is_active()));

create policy profile_photo_replace on storage.objects for update to authenticated
using (bucket_id = 'profile-photos' and name = (select auth.uid())::text || '/avatar' and (select private.is_active()))
with check (bucket_id = 'profile-photos' and name = (select auth.uid())::text || '/avatar' and (select private.is_active()));

create policy profile_photo_remove on storage.objects for delete to authenticated
using (bucket_id = 'profile-photos' and name = (select auth.uid())::text || '/avatar' and (select private.is_active()));

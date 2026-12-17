alter table public.profiles
  add column avatar_path text,
  add constraint profiles_avatar_path_owner_check
    check (avatar_path is null or avatar_path = id::text || '/avatar');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'memokit-profile-avatars',
  'memokit-profile-avatars',
  false,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1
    from storage.buckets
    where id = 'memokit-profile-avatars'
      and public = false
      and file_size_limit = 2097152
      and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[]
  ) then
    raise exception 'The memokit-profile-avatars bucket exists with incompatible privacy or file restrictions.';
  end if;
end;
$$;

create policy memokit_profile_avatars_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'memokit-profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy memokit_profile_avatars_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'memokit-profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy memokit_profile_avatars_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'memokit-profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'memokit-profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Run manually in the Supabase SQL Editor after creating the first account.
-- Replace NULL below with the UUID from Authentication -> Users. This file is not a migration.
do $$
declare
  v_first_admin_id uuid := null; -- REPLACE WITH YOUR EXISTING auth.users UUID
begin
  if v_first_admin_id is null then
    raise exception 'Set v_first_admin_id to an existing auth.users UUID before running this script.';
  end if;

  lock table public.admin_roles in exclusive mode;

  if not exists (select 1 from auth.users where id = v_first_admin_id) then
    raise exception 'The selected user does not exist in auth.users.';
  end if;

  if exists (select 1 from public.admin_roles) then
    raise exception 'Admin bootstrap is closed because at least one admin role already exists.';
  end if;

  insert into public.admin_roles (user_id, role, created_by)
  values (v_first_admin_id, 'SUPER_ADMIN', null);
end;
$$;

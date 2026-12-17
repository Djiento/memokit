-- Audit hardening: restrict read-history writes to tracked resources and tighten view grants.

create or replace function public.validate_seen_resource_update()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_resource_id uuid;
  v_discovered_at timestamptz;
begin
  select ru.resource_id, ru.discovered_at into v_resource_id, v_discovered_at
    from public.resource_updates ru where ru.id = new.update_id;

  if not found or not exists (
    select 1 from public.user_resource_library library
     where library.user_id = new.user_id
       and library.resource_id = v_resource_id
       and library.track_updates
       and library.deleted_at is null
  ) then
    raise exception using errcode = '23514', message = 'Only a tracked resource update can be marked as seen.';
  end if;

  new.seen_at := coalesce(new.seen_at, statement_timestamp());
  update public.user_resource_library
     set last_seen_update_at = greatest(coalesce(last_seen_update_at, '-infinity'::timestamptz), v_discovered_at)
   where user_id = new.user_id and resource_id = v_resource_id;

  return new;
end;
$$;

revoke all on function public.validate_seen_resource_update() from public, anon, authenticated;

drop policy if exists developer_resources_delete_own on public.developer_resources;
create policy developer_resources_delete_own on public.developer_resources for delete to authenticated
  using (owner_id = (select auth.uid()) and not is_system);
grant delete on public.developer_resources to authenticated;

revoke all on public.user_unread_resource_updates from public, anon, authenticated;
grant select on public.user_unread_resource_updates to authenticated;

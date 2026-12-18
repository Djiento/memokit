-- MemoKit Phase 14: additive, owner-scoped synchronization primitives.

create table public.sync_devices (
  owner_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default statement_timestamp(),
  last_seen_at timestamptz not null default statement_timestamp(),
  last_synced_at timestamptz,
  last_cursor bigint not null default 0 check (last_cursor >= 0),
  offered_cursor bigint not null default 0 check (offered_cursor >= 0),
  revoked_at timestamptz,
  primary key (owner_id, device_id)
);

create table public.memo_sync_operations (
  owner_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  device_id uuid not null,
  memo_id uuid not null,
  operation_type text not null check (operation_type in ('CREATE', 'UPDATE', 'DELETE', 'FAVORITE')),
  request jsonb not null check (jsonb_typeof(request) = 'object'),
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  created_at timestamptz not null default statement_timestamp(),
  processed_at timestamptz,
  primary key (owner_id, operation_id),
  foreign key (owner_id, device_id) references public.sync_devices(owner_id, device_id) on delete cascade
);
create index memo_sync_operations_owner_memo_idx
  on public.memo_sync_operations(owner_id, memo_id, created_at);

create table public.memo_sync_conflicts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  operation_id uuid not null,
  memo_id uuid not null,
  operation_type text not null check (operation_type in ('CREATE', 'UPDATE', 'DELETE')),
  base_revision integer not null check (base_revision >= 0),
  local_payload jsonb not null check (jsonb_typeof(local_payload) = 'object'),
  remote_snapshot jsonb not null check (jsonb_typeof(remote_snapshot) = 'object'),
  status text not null default 'OPEN' check (status in ('OPEN', 'RESOLVED')),
  resolution text check (resolution is null or resolution in ('LOCAL', 'REMOTE')),
  created_at timestamptz not null default statement_timestamp(),
  resolved_at timestamptz,
  unique (owner_id, operation_id),
  foreign key (owner_id, device_id) references public.sync_devices(owner_id, device_id) on delete cascade,
  foreign key (owner_id, operation_id) references public.memo_sync_operations(owner_id, operation_id) on delete cascade,
  foreign key (memo_id, owner_id) references public.memos(id, owner_id) on delete cascade
);
create index memo_sync_conflicts_owner_status_idx
  on public.memo_sync_conflicts(owner_id, status, created_at desc);

create table public.memo_sync_changes (
  change_id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  memo_id uuid not null,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_at timestamptz not null default statement_timestamp()
);
create index memo_sync_changes_owner_cursor_idx
  on public.memo_sync_changes(owner_id, change_id);

alter table public.sync_devices enable row level security;
alter table public.memo_sync_operations enable row level security;
alter table public.memo_sync_conflicts enable row level security;
alter table public.memo_sync_changes enable row level security;

create policy sync_devices_select_own on public.sync_devices
  for select to authenticated using (owner_id = (select auth.uid()));
create policy memo_sync_operations_select_own on public.memo_sync_operations
  for select to authenticated using (owner_id = (select auth.uid()));
create policy memo_sync_conflicts_select_own on public.memo_sync_conflicts
  for select to authenticated using (owner_id = (select auth.uid()));
create policy memo_sync_changes_select_own on public.memo_sync_changes
  for select to authenticated using (owner_id = (select auth.uid()));

revoke all on public.sync_devices, public.memo_sync_operations,
  public.memo_sync_conflicts, public.memo_sync_changes from public, anon, authenticated;

create or replace function public.memo_sync_snapshot(p_memo_id uuid, p_owner_id uuid)
returns jsonb
language sql
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'id', m.id,
    'client_id', m.client_id,
    'owner_id', m.owner_id,
    'title', m.title,
    'description', m.description,
    'memo_type', m.memo_type,
    'content', m.content,
    'code_language', m.code_language,
    'technology_id', m.technology_id,
    'collection_id', m.collection_id,
    'visibility', m.visibility,
    'revision', m.revision,
    'serverRevision', m.revision,
    'created_at', m.created_at,
    'updated_at', m.updated_at,
    'deleted_at', m.deleted_at,
    'archived_at', m.archived_at,
    'published_at', m.published_at,
    'category', case when c.id is null then null else jsonb_build_object('id', c.id, 'name', c.name) end,
    'technology', case when t.id is null then null else jsonb_build_object('id', t.id, 'name', t.name, 'category_id', t.category_id) end,
    'collection', case when cl.id is null then null else jsonb_build_object('id', cl.id, 'name', cl.name, 'technology_id', cl.technology_id) end,
    'tags', coalesce((
      select jsonb_agg(jsonb_build_object('id', tag.id, 'name', tag.name, 'slug', tag.slug, 'color', tag.color) order by tag.slug)
        from public.memo_tags link
        join public.tags tag on tag.id = link.tag_id and tag.owner_id = link.owner_id
       where link.memo_id = m.id and link.owner_id = m.owner_id
    ), '[]'::jsonb),
    'isFavorite', exists (
      select 1 from public.favorites favorite
       where favorite.memo_id = m.id and favorite.owner_id = m.owner_id
    )
  )
    from public.memos m
    left join public.technologies t on t.id = m.technology_id
    left join public.categories c on c.id = t.category_id
    left join public.collections cl on cl.id = m.collection_id and cl.owner_id = m.owner_id
   where m.id = p_memo_id and m.owner_id = p_owner_id;
$$;

create or replace function public.record_memo_sync_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_memo_id uuid;
  v_owner_id uuid;
  v_snapshot jsonb;
begin
  if tg_op = 'DELETE' then
    v_memo_id := old.memo_id;
    v_owner_id := old.owner_id;
  else
    v_memo_id := new.memo_id;
    v_owner_id := new.owner_id;
  end if;

  v_snapshot := public.memo_sync_snapshot(v_memo_id, v_owner_id);
  if v_snapshot is not null then
    insert into public.memo_sync_changes(owner_id, memo_id, snapshot)
    values (v_owner_id, v_memo_id, v_snapshot);
  end if;
  return null;
end;
$$;

create or replace function public.record_memo_row_sync_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_memo_id uuid;
  v_owner_id uuid;
  v_snapshot jsonb;
begin
  if tg_op = 'DELETE' then
    v_memo_id := old.id;
    v_owner_id := old.owner_id;
  else
    v_memo_id := new.id;
    v_owner_id := new.owner_id;
  end if;

  v_snapshot := public.memo_sync_snapshot(v_memo_id, v_owner_id);
  if v_snapshot is not null then
    insert into public.memo_sync_changes(owner_id, memo_id, snapshot)
    values (v_owner_id, v_memo_id, v_snapshot);
  end if;
  return null;
end;
$$;

create or replace function public.record_tag_sync_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_memo_id uuid;
  v_snapshot jsonb;
begin
  for v_memo_id in
    select link.memo_id
      from public.memo_tags link
     where link.tag_id = new.id and link.owner_id = new.owner_id
  loop
    v_snapshot := public.memo_sync_snapshot(v_memo_id, new.owner_id);
    if v_snapshot is not null then
      insert into public.memo_sync_changes(owner_id, memo_id, snapshot)
      values (new.owner_id, v_memo_id, v_snapshot);
    end if;
  end loop;
  return null;
end;
$$;

create trigger memos_record_sync_change
  after insert or update on public.memos
  for each row execute function public.record_memo_row_sync_change();
create trigger memo_tags_record_sync_change
  after insert or delete on public.memo_tags
  for each row execute function public.record_memo_sync_change();
create trigger favorites_record_sync_change
  after insert or delete on public.favorites
  for each row execute function public.record_memo_sync_change();
create trigger tags_record_sync_change
  after update of name, slug, color on public.tags
  for each row execute function public.record_tag_sync_change();

create or replace function public.sync_assert_active_device(p_device_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required.';
  end if;
  update public.sync_devices
     set last_seen_at = statement_timestamp()
   where owner_id = auth.uid()
     and device_id = p_device_id
     and revoked_at is null;
  return found;
end;
$$;

create or replace function public.sync_register_device(p_device_id uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_device public.sync_devices%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required.';
  end if;
  if p_device_id is null or p_name is null or char_length(trim(p_name)) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'A valid device id and name are required.';
  end if;

  insert into public.sync_devices(owner_id, device_id, name)
  values (auth.uid(), p_device_id, trim(p_name))
  on conflict (owner_id, device_id) do update
    set name = excluded.name, last_seen_at = statement_timestamp()
    where public.sync_devices.revoked_at is null
  returning * into v_device;

  if not found then
    select * into v_device from public.sync_devices
     where owner_id = auth.uid() and device_id = p_device_id;
    return jsonb_build_object('ok', false, 'revoked', true);
  end if;
  return jsonb_build_object(
    'ok', true, 'deviceId', v_device.device_id, 'name', v_device.name,
    'lastSeenAt', v_device.last_seen_at, 'lastSyncedAt', v_device.last_synced_at,
    'lastCursor', v_device.last_cursor
  );
end;
$$;

create or replace function public.sync_list_devices()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required.';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'deviceId', device.device_id, 'name', device.name,
      'createdAt', device.created_at, 'lastSeenAt', device.last_seen_at,
      'lastSyncedAt', device.last_synced_at, 'revokedAt', device.revoked_at,
      'lastCursor', device.last_cursor
    ) order by device.last_seen_at desc)
    from public.sync_devices device where device.owner_id = auth.uid()
  ), '[]'::jsonb);
end;
$$;

create or replace function public.sync_revoke_device(p_device_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_revoked_at timestamptz;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required.';
  end if;
  update public.sync_devices
     set revoked_at = coalesce(revoked_at, statement_timestamp())
   where owner_id = auth.uid() and device_id = p_device_id
  returning revoked_at into v_revoked_at;
  return jsonb_build_object('revoked', found, 'revokedAt', v_revoked_at);
end;
$$;

create or replace function public.sync_list_conflicts()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required.';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', conflict.id, 'memoId', conflict.memo_id,
      'operation', conflict.operation_type, 'baseRevision', conflict.base_revision,
      'local', conflict.local_payload, 'remote', conflict.remote_snapshot,
      'createdAt', conflict.created_at
    ) order by conflict.created_at)
    from public.memo_sync_conflicts conflict
    where conflict.owner_id = auth.uid() and conflict.status = 'OPEN'
  ), '[]'::jsonb);
end;
$$;

create or replace function public.sync_replace_memo_tags(p_memo_id uuid, p_tags jsonb)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_tag jsonb;
  v_tag_id uuid;
  v_tag_ids uuid[] := array[]::uuid[];
  v_name text;
  v_slug text;
begin
  if p_tags is null or jsonb_typeof(p_tags) <> 'array' then
    raise exception using errcode = '22023', message = 'Tags must be an array.';
  end if;
  if jsonb_array_length(p_tags) > 100 then
    raise exception using errcode = '22023', message = 'Too many tags.';
  end if;

  for v_tag in select value from jsonb_array_elements(p_tags)
  loop
    v_name := nullif(trim(v_tag ->> 'name'), '');
    v_slug := nullif(trim(v_tag ->> 'slug'), '');
    if v_name is null or char_length(v_name) > 50
       or v_slug is null or v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
      raise exception using errcode = '22023', message = 'A tag is invalid.';
    end if;

    insert into public.tags(owner_id, name, slug, color)
    values (auth.uid(), v_name, v_slug, nullif(v_tag ->> 'color', ''))
    on conflict (owner_id, slug) do update
      set name = excluded.name,
          color = coalesce(excluded.color, public.tags.color)
    returning id into v_tag_id;
    v_tag_ids := array_append(v_tag_ids, v_tag_id);

    insert into public.memo_tags(memo_id, tag_id, owner_id)
    values (p_memo_id, v_tag_id, auth.uid())
    on conflict (memo_id, tag_id) do nothing;
  end loop;

  if cardinality(v_tag_ids) = 0 then
    delete from public.memo_tags
     where memo_id = p_memo_id and owner_id = auth.uid();
  else
    delete from public.memo_tags
     where memo_id = p_memo_id and owner_id = auth.uid()
       and not (tag_id = any(v_tag_ids));
  end if;
end;
$$;

create or replace function public.sync_pull(p_device_id uuid, p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_cursor bigint;
  v_next_cursor bigint;
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 200));
  v_count integer := 0;
  v_has_more boolean := false;
  v_change record;
  v_changes jsonb := '[]'::jsonb;
begin
  if not public.sync_assert_active_device(p_device_id) then
    raise exception using errcode = '42501', message = 'This device is revoked or not registered.';
  end if;
  select last_cursor into v_cursor from public.sync_devices
   where owner_id = auth.uid() and device_id = p_device_id;
  v_next_cursor := v_cursor;

  for v_change in
    select change.change_id, change.memo_id, change.snapshot
      from public.memo_sync_changes change
     where change.owner_id = auth.uid() and change.change_id > v_cursor
     order by change.change_id
     limit v_limit + 1
  loop
    if v_count = v_limit then
      v_has_more := true;
      exit;
    end if;
    v_changes := v_changes || jsonb_build_array(jsonb_build_object(
      'cursor', v_change.change_id, 'memoId', v_change.memo_id, 'memo', v_change.snapshot
    ));
    v_next_cursor := v_change.change_id;
    v_count := v_count + 1;
  end loop;

  update public.sync_devices
     set offered_cursor = greatest(offered_cursor, v_next_cursor)
   where owner_id = auth.uid() and device_id = p_device_id;

  return jsonb_build_object('changes', v_changes, 'nextCursor', v_next_cursor, 'hasMore', v_has_more);
end;
$$;

create or replace function public.sync_ack(p_device_id uuid, p_cursor bigint)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_current_cursor bigint;
  v_offered_cursor bigint;
begin
  if p_cursor is null or p_cursor < 0 then
    raise exception using errcode = '22023', message = 'Invalid sync cursor.';
  end if;
  if not public.sync_assert_active_device(p_device_id) then
    raise exception using errcode = '42501', message = 'This device is revoked or not registered.';
  end if;

  select last_cursor, offered_cursor into v_current_cursor, v_offered_cursor from public.sync_devices
   where owner_id = auth.uid() and device_id = p_device_id for update;
  if p_cursor > v_current_cursor and p_cursor > v_offered_cursor then
    raise exception using errcode = '22023', message = 'The cursor was not issued to this device.';
  end if;

  update public.sync_devices
     set last_cursor = greatest(last_cursor, p_cursor),
         last_synced_at = statement_timestamp()
   where owner_id = auth.uid() and device_id = p_device_id;
  return jsonb_build_object('cursor', greatest(v_current_cursor, p_cursor));
end;
$$;

create or replace function public.sync_push(p_device_id uuid, p_operations jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_operation_id uuid;
  v_memo_id uuid;
  v_type text;
  v_base_revision integer;
  v_payload jsonb;
  v_request jsonb;
  v_result jsonb;
  v_existing_request jsonb;
  v_existing_result jsonb;
  v_current public.memos%rowtype;
  v_revision integer;
  v_conflict_id uuid;
  v_results jsonb := '[]'::jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication required.';
  end if;
  if not public.sync_assert_active_device(p_device_id) then
    raise exception using errcode = '42501', message = 'This device is revoked or not registered.';
  end if;
  if p_operations is null or jsonb_typeof(p_operations) <> 'array'
     or jsonb_array_length(p_operations) > 25 then
    raise exception using errcode = '22023', message = 'A batch can contain at most 25 operations.';
  end if;

  for v_item in select value from jsonb_array_elements(p_operations)
  loop
    v_result := null;
    v_operation_id := nullif(v_item ->> 'id', '')::uuid;
    v_memo_id := nullif(v_item ->> 'memoId', '')::uuid;
    v_type := v_item ->> 'operation';
    v_base_revision := coalesce(nullif(v_item ->> 'baseRevision', '')::integer, 0);
    v_payload := v_item -> 'payload';
    v_request := jsonb_build_object(
      'id', v_operation_id, 'memoId', v_memo_id, 'operation', v_type,
      'baseRevision', v_base_revision, 'payload', v_payload
    );

    if v_operation_id is null or v_memo_id is null
       or v_type is null or v_type not in ('CREATE', 'UPDATE', 'DELETE', 'FAVORITE')
       or v_base_revision < 0 or jsonb_typeof(v_payload) is distinct from 'object'
       or (v_type = 'CREATE' and v_base_revision <> 0) then
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'id', v_item ->> 'id', 'status', 'FAILED', 'error', 'invalid_operation'
      ));
      continue;
    end if;

    select request, result into v_existing_request, v_existing_result
      from public.memo_sync_operations
     where owner_id = v_user_id and operation_id = v_operation_id;
    if found then
      if v_existing_request <> v_request then
        v_results := v_results || jsonb_build_array(jsonb_build_object(
          'id', v_operation_id, 'status', 'FAILED', 'error', 'idempotency_key_reused'
        ));
      else
        v_results := v_results || jsonb_build_array(v_existing_result);
      end if;
      continue;
    end if;

    insert into public.memo_sync_operations(
      owner_id, operation_id, device_id, memo_id, operation_type, request, result
    ) values (
      v_user_id, v_operation_id, p_device_id, v_memo_id, v_type, v_request,
      jsonb_build_object('id', v_operation_id, 'status', 'PROCESSING')
    ) on conflict (owner_id, operation_id) do nothing;
    if not found then
      select request, result into v_existing_request, v_existing_result
        from public.memo_sync_operations
       where owner_id = v_user_id and operation_id = v_operation_id;
      if v_existing_request <> v_request then
        v_result := jsonb_build_object('id', v_operation_id, 'status', 'FAILED', 'error', 'idempotency_key_reused');
      else
        v_result := v_existing_result;
      end if;
      v_results := v_results || jsonb_build_array(v_result);
      continue;
    end if;

    begin
      if v_type = 'CREATE' then
        select * into v_current from public.memos
         where id = v_memo_id and owner_id = v_user_id for update;
        if found then
          if v_payload ->> 'client_id' is not null
             and v_current.client_id = nullif(v_payload ->> 'client_id', '')::uuid then
            v_result := jsonb_build_object(
              'id', v_operation_id, 'status', 'ACCEPTED',
              'memoId', v_current.id, 'revision', v_current.revision
            );
          else
            v_result := jsonb_build_object('id', v_operation_id, 'status', 'FAILED', 'error', 'memo_id_collision');
          end if;
        else
          if exists (
            select 1 from public.memos memo
             where memo.owner_id = v_user_id
               and memo.client_id = nullif(v_payload ->> 'client_id', '')::uuid
          ) then
            v_result := jsonb_build_object('id', v_operation_id, 'status', 'FAILED', 'error', 'client_id_already_used');
          else
            insert into public.memos(
              id, owner_id, client_id, title, description, memo_type, content,
              code_language, technology_id, collection_id, visibility, published_at
            ) values (
              v_memo_id, v_user_id, nullif(v_payload ->> 'client_id', '')::uuid,
              v_payload ->> 'title', nullif(v_payload ->> 'description', ''),
              (v_payload ->> 'memo_type')::public.memo_type, v_payload ->> 'content',
              nullif(v_payload ->> 'code_language', ''),
              (v_payload ->> 'technology_id')::uuid,
              nullif(v_payload ->> 'collection_id', '')::uuid,
              (v_payload ->> 'visibility')::public.memo_visibility,
              case when v_payload ->> 'visibility' = 'PUBLIC'
                then coalesce(nullif(v_payload ->> 'published_at', '')::timestamptz, statement_timestamp())
                else null end
            ) returning revision into v_revision;
            perform public.sync_replace_memo_tags(v_memo_id, v_payload -> 'tags');
            if coalesce((v_payload ->> 'isFavorite')::boolean, false) then
              insert into public.favorites(owner_id, memo_id)
              values (v_user_id, v_memo_id) on conflict (owner_id, memo_id) do nothing;
            end if;
            v_result := jsonb_build_object(
              'id', v_operation_id, 'status', 'ACCEPTED',
              'memoId', v_memo_id, 'revision', v_revision
            );
          end if;
        end if;
      elsif v_type = 'FAVORITE' then
        select * into v_current from public.memos
         where id = v_memo_id and owner_id = v_user_id for update;
        if not found or v_current.deleted_at is not null then
          v_result := jsonb_build_object('id', v_operation_id, 'status', 'FAILED', 'error', 'memo_unavailable');
        elsif coalesce((v_payload ->> 'isFavorite')::boolean, false) then
          insert into public.favorites(owner_id, memo_id)
          values (v_user_id, v_memo_id) on conflict (owner_id, memo_id) do nothing;
          v_result := jsonb_build_object(
            'id', v_operation_id, 'status', 'ACCEPTED',
            'memoId', v_memo_id, 'revision', v_current.revision
          );
        else
          delete from public.favorites where owner_id = v_user_id and memo_id = v_memo_id;
          v_result := jsonb_build_object(
            'id', v_operation_id, 'status', 'ACCEPTED',
            'memoId', v_memo_id, 'revision', v_current.revision
          );
        end if;
      else
        select * into v_current from public.memos
         where id = v_memo_id and owner_id = v_user_id for update;
        if not found then
          v_result := jsonb_build_object('id', v_operation_id, 'status', 'FAILED', 'error', 'memo_unavailable');
        elsif v_type = 'DELETE' and v_current.deleted_at is not null then
          v_result := jsonb_build_object(
            'id', v_operation_id, 'status', 'ACCEPTED',
            'memoId', v_memo_id, 'revision', v_current.revision
          );
        elsif v_current.revision <> v_base_revision then
          v_conflict_id := gen_random_uuid();
          insert into public.memo_sync_conflicts(
            id, owner_id, device_id, operation_id, memo_id, operation_type,
            base_revision, local_payload, remote_snapshot
          ) values (
            v_conflict_id, v_user_id, p_device_id, v_operation_id, v_memo_id,
            v_type, v_base_revision, v_payload,
            public.memo_sync_snapshot(v_memo_id, v_user_id)
          );
          v_result := jsonb_build_object(
            'id', v_operation_id, 'status', 'CONFLICT',
            'conflictId', v_conflict_id, 'memoId', v_memo_id,
            'revision', v_current.revision,
            'remote', public.memo_sync_snapshot(v_memo_id, v_user_id)
          );
        elsif v_current.deleted_at is not null then
          v_result := jsonb_build_object('id', v_operation_id, 'status', 'FAILED', 'error', 'memo_deleted');
        elsif v_type = 'DELETE' then
          update public.memos set deleted_at = statement_timestamp()
           where id = v_memo_id and owner_id = v_user_id
          returning revision into v_revision;
          v_result := jsonb_build_object(
            'id', v_operation_id, 'status', 'ACCEPTED',
            'memoId', v_memo_id, 'revision', v_revision
          );
        else
          update public.memos
             set title = v_payload ->> 'title',
                 description = nullif(v_payload ->> 'description', ''),
                 memo_type = (v_payload ->> 'memo_type')::public.memo_type,
                 content = v_payload ->> 'content',
                 code_language = nullif(v_payload ->> 'code_language', ''),
                 technology_id = (v_payload ->> 'technology_id')::uuid,
                 collection_id = nullif(v_payload ->> 'collection_id', '')::uuid,
                 visibility = (v_payload ->> 'visibility')::public.memo_visibility,
                 published_at = case when v_payload ->> 'visibility' = 'PUBLIC'
                   then coalesce(nullif(v_payload ->> 'published_at', '')::timestamptz, statement_timestamp())
                   else null end
           where id = v_memo_id and owner_id = v_user_id and deleted_at is null
          returning revision into v_revision;
          perform public.sync_replace_memo_tags(v_memo_id, v_payload -> 'tags');
          if coalesce((v_payload ->> 'isFavorite')::boolean, false) then
            insert into public.favorites(owner_id, memo_id)
            values (v_user_id, v_memo_id) on conflict (owner_id, memo_id) do nothing;
          else
            delete from public.favorites where owner_id = v_user_id and memo_id = v_memo_id;
          end if;
          v_result := jsonb_build_object(
            'id', v_operation_id, 'status', 'ACCEPTED',
            'memoId', v_memo_id, 'revision', v_revision
          );
        end if;
      end if;
    exception
      when check_violation or foreign_key_violation or not_null_violation
        or unique_violation or invalid_text_representation or string_data_right_truncation
        or invalid_datetime_format or numeric_value_out_of_range then
        v_result := jsonb_build_object(
          'id', v_operation_id, 'status', 'FAILED',
          'error', 'invalid_payload',
          'message', 'Les données du mémo ou ses associations ne sont pas valides.'
        );
    end;

    update public.memo_sync_operations
       set result = v_result, processed_at = statement_timestamp()
     where owner_id = v_user_id and operation_id = v_operation_id;
    v_results := v_results || jsonb_build_array(v_result);
  end loop;

  return jsonb_build_object('results', v_results);
end;
$$;

create or replace function public.sync_resolve_conflict(
  p_device_id uuid,
  p_conflict_id uuid,
  p_choice text,
  p_operation_id uuid,
  p_local_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_conflict public.memo_sync_conflicts%rowtype;
  v_memo public.memos%rowtype;
  v_resolution_request jsonb;
  v_existing_request jsonb;
  v_existing_result jsonb;
  v_revision integer;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication required.';
  end if;
  if not public.sync_assert_active_device(p_device_id) then
    raise exception using errcode = '42501', message = 'This device is revoked or not registered.';
  end if;
  if p_choice is null or p_choice not in ('LOCAL', 'REMOTE')
     or p_conflict_id is null or p_operation_id is null then
    raise exception using errcode = '22023', message = 'Invalid conflict resolution.';
  end if;
  v_resolution_request := jsonb_build_object(
    'conflictId', p_conflict_id, 'choice', p_choice, 'operationId', p_operation_id,
    'localPayload', p_local_payload
  );

  select request, result into v_existing_request, v_existing_result
    from public.memo_sync_operations
   where owner_id = v_user_id and operation_id = p_operation_id;
  if found then
    if v_existing_request <> v_resolution_request then
      raise exception using errcode = '22023', message = 'Idempotency key was reused.';
    end if;
    return v_existing_result;
  end if;

  insert into public.memo_sync_operations(
    owner_id, operation_id, device_id, memo_id, operation_type, request, result
  )
  select v_user_id, p_operation_id, p_device_id, conflict.memo_id,
         conflict.operation_type, v_resolution_request,
         jsonb_build_object('status', 'PROCESSING')
    from public.memo_sync_conflicts conflict
   where conflict.id = p_conflict_id and conflict.owner_id = v_user_id
  on conflict (owner_id, operation_id) do nothing;
  if not found then
    select request, result into v_existing_request, v_existing_result
      from public.memo_sync_operations
     where owner_id = v_user_id and operation_id = p_operation_id;
    if v_existing_request <> v_resolution_request then
      raise exception using errcode = '22023', message = 'Idempotency key was reused.';
    end if;
    return v_existing_result;
  end if;

  select * into v_conflict from public.memo_sync_conflicts
   where id = p_conflict_id and owner_id = v_user_id for update;
  if not found or v_conflict.status <> 'OPEN' then
    v_result := jsonb_build_object('status', 'FAILED', 'error', 'conflict_unavailable');
  elsif p_choice = 'LOCAL'
        and v_conflict.operation_type <> 'DELETE'
        and (p_local_payload is null or jsonb_typeof(p_local_payload) <> 'object') then
    v_result := jsonb_build_object('status', 'FAILED', 'error', 'local_version_unavailable');
  else
    select * into v_memo from public.memos
     where id = v_conflict.memo_id and owner_id = v_user_id for update;
    if not found then
      v_result := jsonb_build_object('status', 'FAILED', 'error', 'memo_unavailable');
    elsif v_memo.revision <> (v_conflict.remote_snapshot ->> 'revision')::integer then
      update public.memo_sync_conflicts
         set remote_snapshot = public.memo_sync_snapshot(v_memo.id, v_user_id)
       where id = v_conflict.id;
      v_result := jsonb_build_object(
        'status', 'CONFLICT', 'remote', public.memo_sync_snapshot(v_memo.id, v_user_id)
      );
    else
      if p_choice = 'LOCAL' then
        if v_conflict.operation_type = 'DELETE' then
          update public.memos set deleted_at = statement_timestamp()
           where id = v_memo.id and owner_id = v_user_id
          returning revision into v_revision;
        else
          update public.memos
             set title = p_local_payload ->> 'title',
                 description = nullif(p_local_payload ->> 'description', ''),
                 memo_type = (p_local_payload ->> 'memo_type')::public.memo_type,
                 content = p_local_payload ->> 'content',
                 code_language = nullif(p_local_payload ->> 'code_language', ''),
                 technology_id = (p_local_payload ->> 'technology_id')::uuid,
                 collection_id = nullif(p_local_payload ->> 'collection_id', '')::uuid,
                 visibility = (p_local_payload ->> 'visibility')::public.memo_visibility,
                 published_at = case when p_local_payload ->> 'visibility' = 'PUBLIC'
                   then coalesce(nullif(p_local_payload ->> 'published_at', '')::timestamptz, statement_timestamp())
                   else null end
           where id = v_memo.id and owner_id = v_user_id and deleted_at is null
          returning revision into v_revision;
          perform public.sync_replace_memo_tags(v_memo.id, p_local_payload -> 'tags');
          if coalesce((p_local_payload ->> 'isFavorite')::boolean, false) then
            insert into public.favorites(owner_id, memo_id)
            values (v_user_id, v_memo.id) on conflict (owner_id, memo_id) do nothing;
          else
            delete from public.favorites where owner_id = v_user_id and memo_id = v_memo.id;
          end if;
        end if;
      else
        v_revision := v_memo.revision;
      end if;

      update public.memo_sync_conflicts
         set status = 'RESOLVED', resolution = p_choice, resolved_at = statement_timestamp()
       where id = v_conflict.id;
      v_result := jsonb_build_object(
        'status', 'RESOLVED', 'choice', p_choice,
        'memo', public.memo_sync_snapshot(v_memo.id, v_user_id),
        'revision', coalesce(v_revision, v_memo.revision)
      );
    end if;
  end if;

  update public.memo_sync_operations
     set result = v_result, processed_at = statement_timestamp()
   where owner_id = v_user_id and operation_id = p_operation_id;
  return v_result;
end;
$$;

revoke all on function public.memo_sync_snapshot(uuid, uuid) from public, anon, authenticated;
revoke all on function public.record_memo_sync_change() from public, anon, authenticated;
revoke all on function public.record_memo_row_sync_change() from public, anon, authenticated;
revoke all on function public.record_tag_sync_change() from public, anon, authenticated;
revoke all on function public.sync_assert_active_device(uuid) from public, anon, authenticated;
revoke all on function public.sync_replace_memo_tags(uuid, jsonb) from public, anon, authenticated;

revoke all on function public.sync_register_device(uuid, text) from public, anon, authenticated;
revoke all on function public.sync_list_devices() from public, anon, authenticated;
revoke all on function public.sync_revoke_device(uuid) from public, anon, authenticated;
revoke all on function public.sync_list_conflicts() from public, anon, authenticated;
revoke all on function public.sync_pull(uuid, integer) from public, anon, authenticated;
revoke all on function public.sync_ack(uuid, bigint) from public, anon, authenticated;
revoke all on function public.sync_push(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.sync_resolve_conflict(uuid, uuid, text, uuid, jsonb) from public, anon, authenticated;

grant execute on function public.sync_register_device(uuid, text) to authenticated;
grant execute on function public.sync_list_devices() to authenticated;
grant execute on function public.sync_revoke_device(uuid) to authenticated;
grant execute on function public.sync_list_conflicts() to authenticated;
grant execute on function public.sync_pull(uuid, integer) to authenticated;
grant execute on function public.sync_ack(uuid, bigint) to authenticated;
grant execute on function public.sync_push(uuid, jsonb) to authenticated;
grant execute on function public.sync_resolve_conflict(uuid, uuid, text, uuid, jsonb) to authenticated;

create or replace function public.restore_user_backup(
  p_backup jsonb,
  p_default_technology_id uuid,
  p_restore_preferences boolean,
  p_allow_public_memos boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_category jsonb;
  v_resource jsonb;
  v_source_id uuid;
  v_target_id uuid;
  v_category_id uuid;
  v_technology_id uuid;
  v_collection_id uuid;
  v_tag_id uuid;
  v_resource_id uuid;
  v_resource_category_id uuid;
  v_memo_id uuid;
  v_memo_inserted boolean;
  v_category_map jsonb := '{}'::jsonb;
  v_technology_map jsonb := '{}'::jsonb;
  v_collection_map jsonb := '{}'::jsonb;
  v_tag_map jsonb := '{}'::jsonb;
  v_resource_category_map jsonb := '{}'::jsonb;
  v_resource_map jsonb := '{}'::jsonb;
  v_memo_map jsonb := '{}'::jsonb;
  v_new_memo_ids jsonb := '[]'::jsonb;
  v_memos_inserted integer := 0;
  v_memos_skipped integer := 0;
  v_resources_inserted integer := 0;
  v_resources_skipped integer := 0;
  v_attachments_inserted integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required.';
  end if;

  if jsonb_typeof(p_backup) <> 'object'
     or p_backup #>> '{manifest,product}' <> 'MemoKit'
     or p_backup #>> '{manifest,formatVersion}' <> '1'
     or jsonb_typeof(p_backup #> '{data,memos}') is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Unsupported MemoKit backup format.';
  end if;

  if jsonb_array_length(p_backup #> '{data,memos}') > 2000
     or jsonb_array_length(coalesce(p_backup #> '{data,categories}', '[]'::jsonb)) > 1000
     or jsonb_array_length(coalesce(p_backup #> '{data,technologies}', '[]'::jsonb)) > 1000
     or jsonb_array_length(coalesce(p_backup #> '{data,collections}', '[]'::jsonb)) > 1000
     or jsonb_array_length(coalesce(p_backup #> '{data,tags}', '[]'::jsonb)) > 2000 then
    raise exception using errcode = '22023', message = 'Backup item limit exceeded.';
  end if;

  if not p_allow_public_memos and exists (
    select 1
      from jsonb_array_elements(p_backup #> '{data,memos}') memo
     where memo ->> 'visibility' = 'PUBLIC'
  ) then
    raise exception using errcode = '42501', message = 'Public memo import requires explicit confirmation.';
  end if;

  if p_default_technology_id is not null and not exists (
    select 1
      from public.technologies technology
     where technology.id = p_default_technology_id
       and technology.is_active
       and technology.deleted_at is null
       and (
         technology.owner_id = v_user_id
         or (
           technology.owner_id is null
           and technology.is_system
           and exists (
             select 1 from public.user_technologies selected
              where selected.owner_id = v_user_id
                and selected.technology_id = technology.id
           )
         )
       )
  ) then
    raise exception using errcode = '42501', message = 'Default technology is not available to the authenticated user.';
  end if;

  for v_item in select value from jsonb_array_elements(coalesce(p_backup #> '{data,categories}', '[]'::jsonb))
  loop
    v_source_id := (v_item ->> 'id')::uuid;
    select category.id into v_target_id
      from public.categories category
     where category.owner_id = v_user_id
       and category.slug = v_item ->> 'slug'
     limit 1;
    if v_target_id is null then
      insert into public.categories (
        owner_id, name, slug, description, icon_key, color,
        is_system, is_active, position, created_at, updated_at, deleted_at
      ) values (
        v_user_id, v_item ->> 'name', v_item ->> 'slug',
        v_item ->> 'description', v_item ->> 'iconKey', v_item ->> 'color',
        false, coalesce((v_item ->> 'isActive')::boolean, true),
        coalesce((v_item ->> 'position')::integer, 0),
        coalesce((v_item ->> 'createdAt')::timestamptz, statement_timestamp()),
        coalesce((v_item ->> 'updatedAt')::timestamptz, statement_timestamp()),
        (v_item ->> 'deletedAt')::timestamptz
      ) returning id into v_target_id;
    end if;
    v_category_map := v_category_map || jsonb_build_object(v_source_id::text, v_target_id::text);
    v_target_id := null;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_backup #> '{data,technologies}', '[]'::jsonb))
  loop
    v_source_id := (v_item ->> 'id')::uuid;
    if coalesce((v_item ->> 'isSystem')::boolean, false) then
      select technology.id into v_target_id
        from public.technologies technology
       where technology.owner_id is null
         and technology.is_system
         and technology.slug = v_item ->> 'slug'
         and technology.is_active
         and technology.deleted_at is null
       limit 1;

      if v_target_id is null and p_default_technology_id is not null then
        v_target_id := p_default_technology_id;
      elsif v_target_id is null then
        raise exception using errcode = '23503', message = 'An official technology in the backup is unavailable.';
      end if;
    else
      v_category := v_item -> 'category';
      if coalesce((v_category ->> 'isSystem')::boolean, false) then
        select category.id into v_category_id
          from public.categories category
         where category.owner_id is null
           and category.is_system
           and category.slug = v_category ->> 'slug'
           and category.is_active
           and category.deleted_at is null
         limit 1;
      else
        v_category_id := nullif(v_category_map ->> (v_category ->> 'id'), '')::uuid;
        if v_category_id is null then
          select category.id into v_category_id
            from public.categories category
           where category.owner_id = v_user_id
             and category.slug = v_category ->> 'slug'
           limit 1;
        end if;
        if v_category_id is null then
          insert into public.categories (
            owner_id, name, slug, is_system, is_active, position
          ) values (
            v_user_id, v_category ->> 'name', v_category ->> 'slug', false, true, 0
          ) returning id into v_category_id;
        end if;
      end if;

      if v_category_id is null then
        raise exception using errcode = '23503', message = 'A memo category in the backup is unavailable.';
      end if;
      v_category_map := v_category_map || jsonb_build_object(v_category ->> 'id', v_category_id::text);

      select technology.id into v_target_id
        from public.technologies technology
       where technology.owner_id = v_user_id
         and technology.slug = v_item ->> 'slug'
       limit 1;
      if v_target_id is null then
        insert into public.technologies (
          owner_id, category_id, name, slug, description, icon_key, color,
          is_system, is_active, position, website_url, documentation_url,
          created_at, updated_at, deleted_at
        ) values (
          v_user_id,
          v_category_id,
          v_item ->> 'name', v_item ->> 'slug', v_item ->> 'description',
          v_item ->> 'iconKey', v_item ->> 'color', false,
          coalesce((v_item ->> 'isActive')::boolean, true),
          coalesce((v_item ->> 'position')::integer, 0),
          v_item ->> 'websiteUrl', v_item ->> 'documentationUrl',
          coalesce((v_item ->> 'createdAt')::timestamptz, statement_timestamp()),
          coalesce((v_item ->> 'updatedAt')::timestamptz, statement_timestamp()),
          (v_item ->> 'deletedAt')::timestamptz
        ) returning id into v_target_id;
      end if;
    end if;

    v_technology_map := v_technology_map || jsonb_build_object(v_source_id::text, v_target_id::text);
    if exists (
      select 1 from public.technologies technology
       where technology.id = v_target_id
         and technology.owner_id is null
         and technology.is_system
    ) then
      insert into public.user_technologies (owner_id, technology_id)
      values (v_user_id, v_target_id)
      on conflict (owner_id, technology_id) do nothing;
    end if;
    v_target_id := null;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_backup #> '{data,selectedOfficialTechnologies}', '[]'::jsonb))
  loop
    v_source_id := (v_item ->> 'id')::uuid;
    v_target_id := nullif(v_technology_map ->> v_source_id::text, '')::uuid;
    if v_target_id is null then
      select technology.id into v_target_id
        from public.technologies technology
       where technology.owner_id is null
         and technology.is_system
         and technology.slug = v_item ->> 'slug'
         and technology.is_active
         and technology.deleted_at is null
       limit 1;
    end if;
    if v_target_id is not null and exists (
      select 1 from public.technologies technology
       where technology.id = v_target_id
         and technology.owner_id is null
         and technology.is_system
    ) then
      insert into public.user_technologies (owner_id, technology_id)
      values (v_user_id, v_target_id)
      on conflict (owner_id, technology_id) do nothing;
    end if;
    v_target_id := null;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_backup #> '{data,collections}', '[]'::jsonb))
  loop
    v_source_id := (v_item ->> 'id')::uuid;
    v_technology_id := nullif(v_technology_map ->> (v_item ->> 'technologyId'), '')::uuid;
    if v_technology_id is null then
      raise exception using errcode = '23503', message = 'A collection references an unavailable technology.';
    end if;
    select collection.id into v_target_id
      from public.collections collection
     where collection.owner_id = v_user_id
       and collection.technology_id = v_technology_id
       and collection.slug = v_item ->> 'slug'
     limit 1;
    if v_target_id is null then
      insert into public.collections (
        owner_id, technology_id, name, slug, description, icon_key,
        position, created_at, updated_at, deleted_at
      ) values (
        v_user_id, v_technology_id, v_item ->> 'name', v_item ->> 'slug',
        v_item ->> 'description', v_item ->> 'iconKey',
        coalesce((v_item ->> 'position')::integer, 0),
        coalesce((v_item ->> 'createdAt')::timestamptz, statement_timestamp()),
        coalesce((v_item ->> 'updatedAt')::timestamptz, statement_timestamp()),
        (v_item ->> 'deletedAt')::timestamptz
      ) returning id into v_target_id;
    end if;
    v_collection_map := v_collection_map || jsonb_build_object(v_source_id::text, v_target_id::text);
    v_target_id := null;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_backup #> '{data,tags}', '[]'::jsonb))
  loop
    v_source_id := (v_item ->> 'id')::uuid;
    select tag.id into v_target_id
      from public.tags tag
     where tag.owner_id = v_user_id
       and tag.slug = v_item ->> 'slug'
     limit 1;
    if v_target_id is null then
      insert into public.tags (owner_id, name, slug, color, created_at, updated_at)
      values (
        v_user_id, v_item ->> 'name', v_item ->> 'slug', v_item ->> 'color',
        coalesce((v_item ->> 'createdAt')::timestamptz, statement_timestamp()),
        coalesce((v_item ->> 'updatedAt')::timestamptz, statement_timestamp())
      ) returning id into v_target_id;
    end if;
    v_tag_map := v_tag_map || jsonb_build_object(v_source_id::text, v_target_id::text);
    v_target_id := null;
  end loop;

  for v_item in select value from jsonb_array_elements(p_backup #> '{data,memos}')
  loop
    v_source_id := (v_item ->> 'id')::uuid;
    v_technology_id := nullif(v_technology_map ->> (v_item ->> 'technologyId'), '')::uuid;
    if v_technology_id is null then
      v_technology_id := p_default_technology_id;
    end if;
    if v_technology_id is null then
      raise exception using errcode = '23503', message = 'A memo references an unavailable technology.';
    end if;

    v_collection_id := null;
    if v_item ->> 'collectionId' is not null then
      v_collection_id := nullif(v_collection_map ->> (v_item ->> 'collectionId'), '')::uuid;
      if v_collection_id is null then
        raise exception using errcode = '23503', message = 'A memo references an unavailable collection.';
      end if;
    end if;

    v_memo_id := null;
    select memo.id into v_memo_id
      from public.memos memo
     where memo.owner_id = v_user_id
       and memo.id = v_source_id
     limit 1;
    if v_memo_id is null then
      select memo.id into v_memo_id
        from public.memos memo
       where memo.owner_id = v_user_id
         and lower(trim(memo.title)) = lower(trim(v_item ->> 'title'))
         and memo.memo_type = (v_item ->> 'memoType')::public.memo_type
         and memo.content = v_item ->> 'content'
         and memo.technology_id = v_technology_id
         and memo.collection_id is not distinct from v_collection_id
       order by memo.created_at, memo.id
       limit 1;
    end if;

    v_memo_inserted := false;
    if v_memo_id is null then
      insert into public.memos (
        owner_id, technology_id, collection_id, title, description,
        memo_type, content, code_language, visibility, revision,
        created_at, updated_at, deleted_at, archived_at, published_at
      ) values (
        v_user_id, v_technology_id, v_collection_id,
        v_item ->> 'title', v_item ->> 'description',
        (v_item ->> 'memoType')::public.memo_type, v_item ->> 'content',
        v_item ->> 'codeLanguage', (v_item ->> 'visibility')::public.memo_visibility,
        greatest(coalesce((v_item ->> 'revision')::integer, 1), 1),
        coalesce((v_item ->> 'createdAt')::timestamptz, statement_timestamp()),
        coalesce((v_item ->> 'updatedAt')::timestamptz, statement_timestamp()),
        (v_item ->> 'deletedAt')::timestamptz,
        (v_item ->> 'archivedAt')::timestamptz,
        case
          when v_item ->> 'visibility' = 'PUBLIC'
            then coalesce((v_item ->> 'publishedAt')::timestamptz, statement_timestamp())
          else (v_item ->> 'publishedAt')::timestamptz
        end
      ) returning id into v_memo_id;
      v_memo_inserted := true;
      v_memos_inserted := v_memos_inserted + 1;
      v_new_memo_ids := v_new_memo_ids || jsonb_build_array(v_source_id::text);
    else
      v_memos_skipped := v_memos_skipped + 1;
    end if;
    v_memo_map := v_memo_map || jsonb_build_object(v_source_id::text, v_memo_id::text);

    if v_memo_inserted then
      for v_category in select value from jsonb_array_elements(coalesce(v_item -> 'tags', '[]'::jsonb))
      loop
        v_source_id := nullif(v_category ->> 'id', '')::uuid;
        v_tag_id := null;
        if v_source_id is not null then
          v_tag_id := nullif(v_tag_map ->> v_source_id::text, '')::uuid;
        end if;
        if v_tag_id is null then
          select tag.id into v_tag_id
            from public.tags tag
           where tag.owner_id = v_user_id
             and tag.slug = v_category ->> 'slug'
           limit 1;
        end if;
        if v_tag_id is null then
          insert into public.tags (owner_id, name, slug, color)
          values (v_user_id, v_category ->> 'name', v_category ->> 'slug', v_category ->> 'color')
          returning id into v_tag_id;
        end if;
        if v_source_id is not null then
          v_tag_map := v_tag_map || jsonb_build_object(v_source_id::text, v_tag_id::text);
        end if;
        insert into public.memo_tags (memo_id, tag_id, owner_id)
        values (v_memo_id, v_tag_id, v_user_id)
        on conflict (memo_id, tag_id) do nothing;
      end loop;

      if coalesce((v_item ->> 'favorite')::boolean, false) then
        insert into public.favorites (owner_id, memo_id)
        values (v_user_id, v_memo_id)
        on conflict (owner_id, memo_id) do nothing;
      end if;
    end if;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_backup #> '{data,library,personalResources}', '[]'::jsonb))
  loop
    v_source_id := (v_item ->> 'id')::uuid;
    for v_category in select value from jsonb_array_elements(coalesce(v_item -> 'categories', '[]'::jsonb))
    loop
      v_source_id := (v_category ->> 'id')::uuid;
      if coalesce((v_category ->> 'isSystem')::boolean, false) then
        select category.id into v_resource_category_id
          from public.developer_resource_categories category
         where category.owner_id is null
           and category.is_system
           and category.slug = v_category ->> 'slug'
         limit 1;
      else
        select category.id into v_resource_category_id
          from public.developer_resource_categories category
         where category.owner_id = v_user_id
           and category.slug = v_category ->> 'slug'
         limit 1;
        if v_resource_category_id is null then
          insert into public.developer_resource_categories (owner_id, name, slug, is_system, position)
          values (v_user_id, v_category ->> 'name', v_category ->> 'slug', false, 0)
          returning id into v_resource_category_id;
        end if;
      end if;
      if v_resource_category_id is not null then
        v_resource_category_map := v_resource_category_map ||
          jsonb_build_object(v_category ->> 'id', v_resource_category_id::text);
      end if;
      v_resource_category_id := null;
    end loop;

    v_source_id := (v_item ->> 'id')::uuid;
    select resource.id into v_resource_id
      from public.developer_resources resource
     where resource.owner_id = v_user_id
       and resource.slug = v_item ->> 'slug'
     limit 1;
    if v_resource_id is null then
      insert into public.developer_resources (
        owner_id, resource_type, name, slug, publisher, description,
        website_url, documentation_url, repository_url, marketplace_url,
        package_name, external_identifier, icon_key, latest_version,
        latest_release_at, is_system, is_active, metadata, deleted_at
      ) values (
        v_user_id, (v_item ->> 'resourceType')::public.developer_resource_type,
        v_item ->> 'name', v_item ->> 'slug', v_item ->> 'publisher',
        v_item ->> 'description', v_item ->> 'websiteUrl',
        v_item ->> 'documentationUrl', v_item ->> 'repositoryUrl',
        v_item ->> 'marketplaceUrl', v_item ->> 'packageName',
        v_item ->> 'externalIdentifier', v_item ->> 'iconKey',
        v_item ->> 'latestVersion', (v_item ->> 'latestReleaseAt')::timestamptz,
        false, coalesce((v_item ->> 'isActive')::boolean, true),
        coalesce(v_item -> 'metadata', '{}'::jsonb), (v_item ->> 'deletedAt')::timestamptz
      ) returning id into v_resource_id;
      v_resources_inserted := v_resources_inserted + 1;
    end if;
    v_resource_map := v_resource_map || jsonb_build_object(v_source_id::text, v_resource_id::text);

    for v_category in select value from jsonb_array_elements(coalesce(v_item -> 'categories', '[]'::jsonb))
    loop
      v_resource_category_id := nullif(v_resource_category_map ->> (v_category ->> 'id'), '')::uuid;
      if v_resource_category_id is null then
        if coalesce((v_category ->> 'isSystem')::boolean, false) then
          select category.id into v_resource_category_id
            from public.developer_resource_categories category
           where category.owner_id is null
             and category.is_system
             and category.slug = v_category ->> 'slug'
           limit 1;
        else
          select category.id into v_resource_category_id
            from public.developer_resource_categories category
           where category.owner_id = v_user_id
             and category.slug = v_category ->> 'slug'
           limit 1;
        end if;
      end if;
      if v_resource_category_id is not null then
        insert into public.developer_resource_category_links (resource_id, category_id)
        values (v_resource_id, v_resource_category_id)
        on conflict (resource_id, category_id) do nothing;
      end if;
    end loop;
    v_resource_id := null;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_backup #> '{data,library,entries}', '[]'::jsonb))
  loop
    v_resource := v_item -> 'resource';
    v_source_id := (v_resource ->> 'id')::uuid;
    v_resource_id := nullif(v_resource_map ->> v_source_id::text, '')::uuid;
    if v_resource_id is null and v_resource ->> 'ownerType' = 'personal' then
      select resource.id into v_resource_id
        from public.developer_resources resource
       where resource.owner_id = v_user_id
         and resource.slug = v_resource ->> 'slug'
       limit 1;
    elsif v_resource_id is null then
      select resource.id into v_resource_id
        from public.developer_resources resource
       where resource.owner_id is null
         and resource.is_system
         and resource.is_active
         and resource.deleted_at is null
         and resource.resource_type = (v_resource ->> 'resourceType')::public.developer_resource_type
         and (
           (v_resource ->> 'externalIdentifier' is not null
             and resource.external_identifier = (v_resource ->> 'externalIdentifier'))
           or resource.slug = v_resource ->> 'slug'
         )
       order by (resource.external_identifier = (v_resource ->> 'externalIdentifier')) desc nulls last
       limit 1;
    end if;

    if v_resource_id is null or not exists (
      select 1 from public.developer_resources resource
       where resource.id = v_resource_id
         and resource.is_active
         and resource.deleted_at is null
    ) then
      v_resources_skipped := v_resources_skipped + 1;
      continue;
    end if;

    if not exists (
      select 1 from public.user_resource_library library
       where library.user_id = v_user_id
         and library.resource_id = v_resource_id
    ) then
      insert into public.user_resource_library (
        user_id, resource_id, personal_notes, personal_rating, status,
        is_favorite, track_updates, last_seen_update_at, last_tested_at,
        added_at, deleted_at
      ) values (
        v_user_id, v_resource_id, v_item ->> 'personalNotes',
        (v_item ->> 'personalRating')::smallint,
        (v_item ->> 'status')::public.user_resource_status,
        coalesce((v_item ->> 'isFavorite')::boolean, false),
        coalesce((v_item ->> 'trackUpdates')::boolean, false),
        (v_item ->> 'lastSeenUpdateAt')::timestamptz,
        (v_item ->> 'lastTestedAt')::timestamptz,
        coalesce((v_item ->> 'addedAt')::timestamptz, statement_timestamp()),
        (v_item ->> 'deletedAt')::timestamptz
      );
      v_resources_inserted := v_resources_inserted + 1;
    else
      v_resources_skipped := v_resources_skipped + 1;
    end if;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_backup #> '{data,attachments}', '[]'::jsonb))
  loop
    v_source_id := (v_item ->> 'memoId')::uuid;
    if not (v_new_memo_ids @> jsonb_build_array(v_source_id::text)) then
      continue;
    end if;
    v_memo_id := nullif(v_memo_map ->> v_source_id::text, '')::uuid;
    if v_memo_id is null then
      continue;
    end if;

    if (v_item ->> 'storagePath') is null
       or split_part(v_item ->> 'storagePath', '/', 1) <> v_user_id::text
       or position('..' in v_item ->> 'storagePath') > 0 then
      raise exception using errcode = '22023', message = 'Attachment storage path is invalid.';
    end if;

    insert into public.memo_attachments (
      owner_id, memo_id, bucket_id, storage_path, original_filename, mime_type, size_bytes
    ) values (
      v_user_id, v_memo_id, 'memo-attachments', v_item ->> 'storagePath',
      v_item ->> 'originalFilename', v_item ->> 'mimeType',
      (v_item ->> 'sizeBytes')::bigint
    );
    v_attachments_inserted := v_attachments_inserted + 1;
  end loop;

  if p_restore_preferences and jsonb_typeof(p_backup #> '{data,preferences}') = 'object' then
    update public.user_preferences
       set theme = (p_backup #>> '{data,preferences,theme}')::public.theme_preference,
           language = p_backup #>> '{data,preferences,language}',
           timezone = p_backup #>> '{data,preferences,timezone}',
           preferences = p_backup #> '{data,preferences,values}'
     where user_id = v_user_id;
  end if;

  return jsonb_build_object(
    'memosInserted', v_memos_inserted,
    'memosSkipped', v_memos_skipped,
    'resourcesInserted', v_resources_inserted,
    'resourcesSkipped', v_resources_skipped,
    'attachmentsInserted', v_attachments_inserted,
    'preferencesRestored', p_restore_preferences and jsonb_typeof(p_backup #> '{data,preferences}') = 'object'
  );
end;
$$;

revoke all on function public.restore_user_backup(jsonb, uuid, boolean, boolean) from public, anon;
grant execute on function public.restore_user_backup(jsonb, uuid, boolean, boolean) to authenticated;

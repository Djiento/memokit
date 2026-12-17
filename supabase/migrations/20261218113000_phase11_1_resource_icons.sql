-- Add personal icon selection without changing the existing resource RPC signatures.

create or replace function public.create_personal_developer_resource_with_icon(
  p_name text,
  p_slug text,
  p_resource_type public.developer_resource_type,
  p_publisher text,
  p_description text,
  p_website_url text,
  p_documentation_url text,
  p_repository_url text,
  p_marketplace_url text,
  p_package_name text,
  p_external_identifier text,
  p_latest_version text,
  p_category_id uuid,
  p_icon_key text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_resource_id uuid;
begin
  if p_icon_key is not null and p_icon_key not in (
    'Boxes', 'BrainCircuit', 'Braces', 'Code2', 'Container', 'Database',
    'FileCode2', 'FlaskConical', 'FolderKanban', 'GitBranch', 'Layers3',
    'Paintbrush', 'PanelsTopLeft', 'Puzzle', 'Server', 'ShieldCheck',
    'Smartphone', 'Terminal', 'Wind', 'Wrench'
  ) then
    raise exception using errcode = '22023', message = 'Unsupported icon key.';
  end if;

  v_resource_id := public.create_personal_developer_resource(
    p_name,
    p_slug,
    p_resource_type,
    p_publisher,
    p_description,
    p_website_url,
    p_documentation_url,
    p_repository_url,
    p_marketplace_url,
    p_package_name,
    p_external_identifier,
    p_latest_version,
    p_category_id
  );

  update public.developer_resources
     set icon_key = p_icon_key
   where id = v_resource_id
     and owner_id = (select auth.uid())
     and not is_system
     and deleted_at is null;

  if not found then
    raise exception using errcode = 'P0002', message = 'Personal resource was not found.';
  end if;

  return v_resource_id;
end;
$function$;

revoke all on function public.create_personal_developer_resource_with_icon(
  text, text, public.developer_resource_type, text, text, text, text, text, text,
  text, text, text, uuid, text
) from public, anon;
grant execute on function public.create_personal_developer_resource_with_icon(
  text, text, public.developer_resource_type, text, text, text, text, text, text,
  text, text, text, uuid, text
) to authenticated;

create or replace function public.update_personal_developer_resource_with_icon(
  p_resource_id uuid,
  p_name text,
  p_slug text,
  p_resource_type public.developer_resource_type,
  p_publisher text,
  p_description text,
  p_website_url text,
  p_documentation_url text,
  p_repository_url text,
  p_marketplace_url text,
  p_package_name text,
  p_external_identifier text,
  p_latest_version text,
  p_category_id uuid,
  p_icon_key text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if p_icon_key is not null and p_icon_key not in (
    'Boxes', 'BrainCircuit', 'Braces', 'Code2', 'Container', 'Database',
    'FileCode2', 'FlaskConical', 'FolderKanban', 'GitBranch', 'Layers3',
    'Paintbrush', 'PanelsTopLeft', 'Puzzle', 'Server', 'ShieldCheck',
    'Smartphone', 'Terminal', 'Wind', 'Wrench'
  ) then
    raise exception using errcode = '22023', message = 'Unsupported icon key.';
  end if;

  if not public.update_personal_developer_resource(
    p_resource_id,
    p_name,
    p_slug,
    p_resource_type,
    p_publisher,
    p_description,
    p_website_url,
    p_documentation_url,
    p_repository_url,
    p_marketplace_url,
    p_package_name,
    p_external_identifier,
    p_latest_version,
    p_category_id
  ) then
    return false;
  end if;

  update public.developer_resources
     set icon_key = p_icon_key
   where id = p_resource_id
     and owner_id = (select auth.uid())
     and not is_system
     and deleted_at is null;

  if not found then
    raise exception using errcode = 'P0002', message = 'Personal resource was not found.';
  end if;

  return true;
end;
$function$;

revoke all on function public.update_personal_developer_resource_with_icon(
  uuid, text, text, public.developer_resource_type, text, text, text, text,
  text, text, text, text, text, uuid, text
) from public, anon;
grant execute on function public.update_personal_developer_resource_with_icon(
  uuid, text, text, public.developer_resource_type, text, text, text, text,
  text, text, text, text, text, uuid, text
) to authenticated;

-- Phase 11: paginated resource discovery and verified starter references.
-- This migration is additive and must not be applied remotely without approval.

insert into public.developer_resource_categories (owner_id, name, slug, description, icon_key, is_system, position)
values
  (null, 'Plugins et extensions', 'plugins-extensions', 'Extensions d’éditeurs et plugins de développement.', 'Puzzle', true, 160)
on conflict (owner_id, slug) do nothing;

insert into public.developer_resources (
  owner_id, resource_type, name, slug, publisher, description,
  website_url, documentation_url, repository_url, marketplace_url,
  package_name, external_identifier, icon_key, is_system, is_active
)
values
  (null, 'EXTENSION', 'ESLint', 'eslint-vscode', 'Microsoft', 'Intègre ESLint dans Visual Studio Code.',
    'https://eslint.org/', 'https://eslint.org/docs/latest/', 'https://github.com/microsoft/vscode-eslint',
    'https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint',
    null, 'vscode:dbaeumer.vscode-eslint', 'ShieldCheck', true, true),
  (null, 'EXTENSION', 'GitLens — Git supercharged', 'gitlens-vscode', 'GitKraken', 'Extension Git pour explorer l’historique, les auteurs et les dépôts dans VS Code.',
    'https://gitkraken.com/gitlens', null, 'https://github.com/gitkraken/vscode-gitlens',
    'https://marketplace.visualstudio.com/items?itemName=eamodio.gitlens',
    null, 'vscode:eamodio.gitlens', 'GitBranch', true, true),
  (null, 'EXTENSION', 'Error Lens', 'error-lens-vscode', 'Alexander', 'Met en évidence les erreurs et avertissements des diagnostics directement dans l’éditeur.',
    'https://github.com/usernamehw/vscode-error-lens', null, 'https://github.com/usernamehw/vscode-error-lens',
    'https://marketplace.visualstudio.com/items?itemName=usernamehw.errorlens',
    null, 'vscode:usernamehw.errorlens', 'ShieldCheck', true, true),
  (null, 'EXTENSION', 'Tailwind CSS IntelliSense', 'tailwind-css-intellisense', 'Tailwind Labs', 'Fournit autocomplétion, coloration et diagnostics Tailwind CSS dans VS Code.',
    'https://tailwindcss.com/', 'https://tailwindcss.com/docs', 'https://github.com/tailwindlabs/tailwindcss-intellisense',
    'https://marketplace.visualstudio.com/items?itemName=bradlc.vscode-tailwindcss',
    null, 'vscode:bradlc.vscode-tailwindcss', 'Wind', true, true),
  (null, 'LIBRARY', 'Zod', 'zod', 'Colin McDonnell', 'Bibliothèque TypeScript de validation de schémas avec inférence de types.',
    'https://zod.dev/', 'https://zod.dev/', 'https://github.com/colinhacks/zod', null,
    'zod', 'npm:zod', 'Braces', true, true),
  (null, 'TOOL', 'Vitest', 'vitest', 'VoidZero', 'Framework de tests JavaScript et TypeScript propulsé par Vite.',
    'https://vitest.dev/', 'https://vitest.dev/guide/', 'https://github.com/vitest-dev/vitest', null,
    'vitest', 'npm:vitest', 'FlaskConical', true, true),
  (null, 'TOOL', 'Playwright Test', 'playwright-test', 'Microsoft', 'Outil de tests web multiplateforme pour Chromium, Firefox et WebKit.',
    'https://playwright.dev/', 'https://playwright.dev/docs/intro', 'https://github.com/microsoft/playwright', null,
    '@playwright/test', 'npm:@playwright/test', 'PanelsTopLeft', true, true),
  (null, 'TOOL', 'Vite', 'vite', 'VoidZero', 'Outil frontend pour le développement et la compilation d’applications web.',
    'https://vite.dev/', 'https://vite.dev/guide/', 'https://github.com/vitejs/vite', null,
    'vite', 'npm:vite', 'Wind', true, true)
on conflict do nothing;

insert into public.developer_resource_category_links (resource_id, category_id)
select resource_row.id, category_row.id
  from (values
    ('eslint-vscode', 'plugins-extensions'),
    ('eslint-vscode', 'tests'),
    ('gitlens-vscode', 'plugins-extensions'),
    ('gitlens-vscode', 'productivite'),
    ('error-lens-vscode', 'plugins-extensions'),
    ('error-lens-vscode', 'tests'),
    ('tailwind-css-intellisense', 'plugins-extensions'),
    ('tailwind-css-intellisense', 'frontend'),
    ('tailwind-css-intellisense', 'css-ui'),
    ('zod', 'formulaires-validation'),
    ('vitest', 'tests'),
    ('playwright-test', 'tests'),
    ('vite', 'frontend')
  ) as selected(resource_slug, category_slug)
  join public.developer_resources resource_row
    on resource_row.slug = selected.resource_slug and resource_row.owner_id is null
  join public.developer_resource_categories category_row
    on category_row.slug = selected.category_slug and category_row.owner_id is null
on conflict (resource_id, category_id) do nothing;

create or replace function public.search_developer_resources(
  p_query text default null,
  p_publisher text default null,
  p_types public.developer_resource_type[] default null,
  p_category_id uuid default null,
  p_scope text default 'official',
  p_status public.user_resource_status default null,
  p_personal_only boolean default null,
  p_favorites_only boolean default false,
  p_track_updates boolean default null,
  p_sort text default 'updated'
)
returns table (
  id uuid,
  owner_id uuid,
  name text,
  slug text,
  resource_type public.developer_resource_type,
  publisher text,
  description text,
  website_url text,
  documentation_url text,
  repository_url text,
  marketplace_url text,
  package_name text,
  external_identifier text,
  icon_key text,
  icon_url text,
  latest_version text,
  latest_release_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  is_system boolean,
  library_entry_id uuid,
  user_status public.user_resource_status,
  is_favorite boolean,
  personal_notes text,
  personal_rating smallint,
  track_updates boolean,
  last_tested_at timestamptz,
  added_at timestamptz,
  category_ids uuid[],
  category_names text[]
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select
    resource_row.id,
    resource_row.owner_id,
    resource_row.name,
    resource_row.slug,
    resource_row.resource_type,
    resource_row.publisher,
    resource_row.description,
    resource_row.website_url,
    resource_row.documentation_url,
    resource_row.repository_url,
    resource_row.marketplace_url,
    resource_row.package_name,
    resource_row.external_identifier,
    resource_row.icon_key,
    resource_row.icon_url,
    resource_row.latest_version,
    resource_row.latest_release_at,
    resource_row.created_at,
    resource_row.updated_at,
    resource_row.is_system,
    library_row.id,
    library_row.status,
    coalesce(library_row.is_favorite, false),
    library_row.personal_notes,
    library_row.personal_rating,
    coalesce(library_row.track_updates, false),
    library_row.last_tested_at,
    library_row.added_at,
    coalesce(category_rows.ids, array[]::uuid[]),
    coalesce(category_rows.names, array[]::text[])
  from public.developer_resources as resource_row
  left join public.user_resource_library as library_row
    on library_row.resource_id = resource_row.id
   and library_row.user_id = (select auth.uid())
   and library_row.deleted_at is null
  left join lateral (
    select
      array_agg(category_row.id order by category_row.position, category_row.name) as ids,
      array_agg(category_row.name order by category_row.position, category_row.name) as names
    from public.developer_resource_category_links as category_link
    join public.developer_resource_categories as category_row
      on category_row.id = category_link.category_id
    where category_link.resource_id = resource_row.id
  ) as category_rows on true
  where resource_row.is_active
    and resource_row.deleted_at is null
    and (p_query is null or char_length(p_query) <= 120)
    and (p_publisher is null or char_length(p_publisher) <= 160)
    and (
      (p_scope = 'official' and resource_row.owner_id is null and resource_row.is_system)
      or (p_scope = 'personal' and resource_row.owner_id = (select auth.uid()) and not resource_row.is_system)
      or (p_scope = 'all' and (
        (resource_row.owner_id is null and resource_row.is_system)
        or (resource_row.owner_id = (select auth.uid()) and not resource_row.is_system)
      ))
      or (p_scope = 'saved' and library_row.id is not null)
    )
    and (p_types is null or resource_row.resource_type = any(p_types))
    and (p_category_id is null or exists (
      select 1
      from public.developer_resource_category_links as category_link
      where category_link.resource_id = resource_row.id
        and category_link.category_id = p_category_id
    ))
    and (p_status is null or library_row.status = p_status)
    and (p_personal_only is null
      or (p_personal_only and resource_row.owner_id = (select auth.uid()))
      or (not p_personal_only and resource_row.owner_id is null))
    and (not p_favorites_only or coalesce(library_row.is_favorite, false))
    and (p_track_updates is null or coalesce(library_row.track_updates, false) = p_track_updates)
    and (
      nullif(btrim(p_publisher), '') is null
      or position(lower(btrim(p_publisher)) in lower(coalesce(resource_row.publisher, ''))) > 0
    )
    and (
      nullif(btrim(p_query), '') is null
      or position(lower(btrim(p_query)) in lower(resource_row.name)) > 0
      or position(lower(btrim(p_query)) in lower(coalesce(resource_row.description, ''))) > 0
      or position(lower(btrim(p_query)) in lower(coalesce(resource_row.publisher, ''))) > 0
      or position(lower(btrim(p_query)) in lower(coalesce(resource_row.package_name, ''))) > 0
      or position(lower(btrim(p_query)) in lower(coalesce(resource_row.external_identifier, ''))) > 0
      or position(lower(btrim(p_query)) in lower(resource_row.resource_type::text)) > 0
      or exists (
        select 1
        from public.developer_resource_category_links as category_link
        join public.developer_resource_categories as category_row
          on category_row.id = category_link.category_id
        where category_link.resource_id = resource_row.id
          and position(lower(btrim(p_query)) in lower(category_row.name)) > 0
      )
    )
  order by
    case when p_sort = 'name' then lower(resource_row.name) end asc nulls last,
    case when p_sort = 'recent' then resource_row.created_at end desc nulls last,
    case when p_sort = 'updated' or p_sort not in ('name', 'recent') then resource_row.updated_at end desc nulls last,
    resource_row.id;
$function$;

revoke all on function public.search_developer_resources(
  text, text, public.developer_resource_type[], uuid, text, public.user_resource_status,
  boolean, boolean, boolean, text
) from public, anon;
grant execute on function public.search_developer_resources(
  text, text, public.developer_resource_type[], uuid, text, public.user_resource_status,
  boolean, boolean, boolean, text
) to authenticated;

create or replace function public.create_personal_developer_resource(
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
  p_category_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_resource_id uuid := gen_random_uuid();
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;

  insert into public.developer_resources (
    id, owner_id, resource_type, name, slug, publisher, description,
    website_url, documentation_url, repository_url, marketplace_url,
    package_name, external_identifier, latest_version, is_system, is_active
  )
  values (
    v_resource_id, v_user_id, p_resource_type, p_name, p_slug, p_publisher, p_description,
    p_website_url, p_documentation_url, p_repository_url, p_marketplace_url,
    p_package_name, p_external_identifier, p_latest_version, false, true
  );

  if p_category_id is not null then
    insert into public.developer_resource_category_links (resource_id, category_id)
    values (v_resource_id, p_category_id);
  end if;

  insert into public.user_resource_library (user_id, resource_id)
  values (v_user_id, v_resource_id);

  return v_resource_id;
end;
$function$;

revoke all on function public.create_personal_developer_resource(
  text, text, public.developer_resource_type, text, text, text, text, text, text,
  text, text, text, uuid
) from public, anon;
grant execute on function public.create_personal_developer_resource(
  text, text, public.developer_resource_type, text, text, text, text, text, text,
  text, text, text, uuid
) to authenticated;

create or replace function public.update_personal_developer_resource(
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
  p_category_id uuid
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;

  update public.developer_resources
     set name = p_name,
         slug = p_slug,
         resource_type = p_resource_type,
         publisher = p_publisher,
         description = p_description,
         website_url = p_website_url,
         documentation_url = p_documentation_url,
         repository_url = p_repository_url,
         marketplace_url = p_marketplace_url,
         package_name = p_package_name,
         external_identifier = p_external_identifier,
         latest_version = p_latest_version
   where id = p_resource_id
     and owner_id = v_user_id
     and not is_system
     and deleted_at is null;

  if not found then
    raise exception using errcode = 'P0002', message = 'Personal resource was not found.';
  end if;

  delete from public.developer_resource_category_links
   where resource_id = p_resource_id;

  if p_category_id is not null then
    insert into public.developer_resource_category_links (resource_id, category_id)
    values (p_resource_id, p_category_id);
  end if;

  return true;
end;
$function$;

revoke all on function public.update_personal_developer_resource(
  uuid, text, text, public.developer_resource_type, text, text, text, text,
  text, text, text, text, text, uuid
) from public, anon;
grant execute on function public.update_personal_developer_resource(
  uuid, text, text, public.developer_resource_type, text, text, text, text,
  text, text, text, text, text, uuid
) to authenticated;

create or replace function public.soft_delete_personal_developer_resource(p_resource_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_deleted_at timestamptz := statement_timestamp();
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;

  update public.user_resource_library
     set deleted_at = v_deleted_at
   where user_id = v_user_id
     and resource_id = p_resource_id
     and deleted_at is null;

  update public.developer_resources
     set deleted_at = v_deleted_at,
         is_active = false
   where id = p_resource_id
     and owner_id = v_user_id
     and not is_system
     and deleted_at is null;

  if not found then
    raise exception using errcode = 'P0002', message = 'Personal resource was not found.';
  end if;

  return true;
end;
$function$;

revoke all on function public.soft_delete_personal_developer_resource(uuid) from public, anon;
grant execute on function public.soft_delete_personal_developer_resource(uuid) to authenticated;

-- Developer resource catalog, personal tracking, release notes and safe attachment metadata.

do $$ begin
  create type public.developer_resource_type as enum (
    'LIBRARY', 'FRAMEWORK', 'PLUGIN', 'EXTENSION', 'TOOL', 'SERVICE', 'API', 'AI_TOOL', 'OTHER'
  );
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.user_resource_status as enum (
    'WANT_TO_TRY', 'TESTING', 'TESTED', 'USING', 'ARCHIVED', 'DISMISSED'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.developer_resource_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (description is null or char_length(description) <= 500),
  icon_key text check (icon_key is null or icon_key ~ '^[A-Za-z][A-Za-z0-9]{0,63}$'),
  color text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  is_system boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint developer_resource_categories_system_owner_check check (is_system = (owner_id is null)),
  constraint developer_resource_categories_owner_slug_key unique nulls not distinct (owner_id, slug),
  constraint developer_resource_categories_id_owner_key unique (id, owner_id)
);
create index if not exists developer_resource_categories_owner_position_idx
  on public.developer_resource_categories(owner_id, position);

create table if not exists public.developer_resources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  resource_type public.developer_resource_type not null,
  name text not null check (char_length(trim(name)) between 1 and 160),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  publisher text check (publisher is null or char_length(publisher) <= 160),
  description text check (description is null or char_length(description) <= 4000),
  website_url text check (website_url is null or website_url ~ '^https://'),
  documentation_url text check (documentation_url is null or documentation_url ~ '^https://'),
  repository_url text check (repository_url is null or repository_url ~ '^https://'),
  marketplace_url text check (marketplace_url is null or marketplace_url ~ '^https://'),
  package_name text check (package_name is null or char_length(package_name) <= 255),
  external_identifier text check (external_identifier is null or char_length(external_identifier) <= 255),
  icon_url text check (icon_url is null or icon_url ~ '^https://'),
  icon_key text check (icon_key is null or icon_key ~ '^[A-Za-z][A-Za-z0-9]{0,63}$'),
  icon_storage_path text,
  latest_version text check (latest_version is null or char_length(latest_version) <= 100),
  latest_release_at timestamptz,
  last_checked_at timestamptz,
  is_system boolean not null default false,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint developer_resources_system_owner_check check (is_system = (owner_id is null)),
  constraint developer_resources_owner_slug_key unique nulls not distinct (owner_id, slug),
  constraint developer_resources_id_owner_key unique (id, owner_id),
  constraint developer_resources_icon_path_check check (icon_storage_path is null or icon_storage_path !~* '\.svg($|\?)')
);
create index if not exists developer_resources_owner_type_idx
  on public.developer_resources(owner_id, resource_type, name) where deleted_at is null;
create index if not exists developer_resources_system_type_idx
  on public.developer_resources(resource_type, name) where owner_id is null and is_active and deleted_at is null;
create unique index if not exists developer_resources_external_id_uidx
  on public.developer_resources(
    coalesce(owner_id, '00000000-0000-0000-0000-000000000000'::uuid),
    resource_type, coalesce(publisher, ''), external_identifier
  ) where external_identifier is not null;

create table if not exists public.developer_resource_category_links (
  resource_id uuid not null references public.developer_resources(id) on delete cascade,
  category_id uuid not null references public.developer_resource_categories(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (resource_id, category_id)
);
create index if not exists developer_resource_category_links_category_idx
  on public.developer_resource_category_links(category_id, resource_id);

create table if not exists public.user_resource_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resource_id uuid not null references public.developer_resources(id) on delete restrict,
  resource_owner_id uuid references auth.users(id) on delete cascade,
  personal_notes text check (personal_notes is null or char_length(personal_notes) <= 10000),
  personal_rating smallint check (personal_rating is null or personal_rating between 1 and 5),
  status public.user_resource_status not null default 'WANT_TO_TRY',
  is_favorite boolean not null default false,
  track_updates boolean not null default false,
  last_seen_update_at timestamptz,
  last_tested_at timestamptz,
  added_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint user_resource_library_user_resource_key unique (user_id, resource_id)
);
create index if not exists user_resource_library_user_status_idx
  on public.user_resource_library(user_id, status, added_at desc) where deleted_at is null;
create index if not exists user_resource_library_update_tracking_idx
  on public.user_resource_library(user_id, resource_id) where track_updates and deleted_at is null;

create table if not exists public.resource_updates (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.developer_resources(id) on delete cascade,
  version text check (version is null or char_length(version) <= 100),
  external_id text check (external_id is null or char_length(external_id) <= 255),
  title text not null check (char_length(trim(title)) between 1 and 300),
  description text check (description is null or char_length(description) <= 10000),
  release_url text check (release_url is null or release_url ~ '^https://'),
  source text not null check (char_length(trim(source)) between 1 and 100),
  released_at timestamptz,
  discovered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint resource_updates_resource_external_id_key unique (resource_id, source, external_id)
);
create index if not exists resource_updates_resource_released_idx
  on public.resource_updates(resource_id, coalesce(released_at, discovered_at) desc);

create table if not exists public.user_seen_resource_updates (
  user_id uuid not null references auth.users(id) on delete cascade,
  update_id uuid not null references public.resource_updates(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, update_id)
);
create index if not exists user_seen_resource_updates_user_seen_idx
  on public.user_seen_resource_updates(user_id, seen_at desc);

create table if not exists public.memo_attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  memo_id uuid not null,
  bucket_id text not null default 'memo-attachments' check (bucket_id = 'memo-attachments'),
  storage_path text not null unique,
  original_filename text not null check (char_length(trim(original_filename)) between 1 and 255),
  mime_type text not null check (mime_type in ('application/pdf', 'application/json', 'text/plain', 'text/markdown', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now(),
  constraint memo_attachments_memo_owner_fkey foreign key (memo_id, owner_id)
    references public.memos(id, owner_id) on delete cascade,
  constraint memo_attachments_path_owner_check check (split_part(storage_path, '/', 1) = owner_id::text)
);
create index if not exists memo_attachments_owner_memo_idx on public.memo_attachments(owner_id, memo_id);

create or replace function public.validate_resource_category_link()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_resource_owner uuid;
  v_category_owner uuid;
begin
  select owner_id into v_resource_owner from public.developer_resources where id = new.resource_id;
  select owner_id into v_category_owner from public.developer_resource_categories where id = new.category_id;

  if not found then
    raise exception using errcode = '23503', message = 'Resource or category does not exist.';
  end if;

  if v_category_owner is not null and v_category_owner is distinct from v_resource_owner then
    raise exception using errcode = '23514', message = 'A resource can only use a global category or a category with the same owner.';
  end if;

  return new;
end;
$$;
drop trigger if exists developer_resource_category_links_validate on public.developer_resource_category_links;
create trigger developer_resource_category_links_validate
  before insert or update on public.developer_resource_category_links
  for each row execute function public.validate_resource_category_link();

create or replace function public.validate_user_resource_link()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_resource_owner uuid;
begin
  select owner_id into v_resource_owner
    from public.developer_resources
    where id = new.resource_id and is_active and deleted_at is null;

  if not found then
    raise exception using errcode = '23503', message = 'Resource is unavailable.';
  end if;

  if v_resource_owner is not null and v_resource_owner is distinct from new.user_id then
    raise exception using errcode = '23514', message = 'A personal resource can only be saved by its owner.';
  end if;

  new.resource_owner_id := v_resource_owner;
  return new;
end;
$$;
drop trigger if exists user_resource_library_validate on public.user_resource_library;
create trigger user_resource_library_validate
  before insert or update of user_id, resource_id on public.user_resource_library
  for each row execute function public.validate_user_resource_link();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$ begin new.updated_at := statement_timestamp(); return new; end; $$;
drop trigger if exists developer_resource_categories_set_updated_at on public.developer_resource_categories;
create trigger developer_resource_categories_set_updated_at before update on public.developer_resource_categories
  for each row execute function public.set_updated_at();
drop trigger if exists developer_resources_set_updated_at on public.developer_resources;
create trigger developer_resources_set_updated_at before update on public.developer_resources
  for each row execute function public.set_updated_at();
drop trigger if exists user_resource_library_set_updated_at on public.user_resource_library;
create trigger user_resource_library_set_updated_at before update on public.user_resource_library
  for each row execute function public.set_updated_at();

create or replace view public.user_unread_resource_updates
with (security_invoker = true)
as
  select library.user_id, library.resource_id, update_row.id as update_id,
         update_row.version, update_row.title, update_row.description,
         update_row.release_url, update_row.source, update_row.released_at,
         update_row.discovered_at
    from public.user_resource_library library
    join public.resource_updates update_row on update_row.resource_id = library.resource_id
   where library.deleted_at is null
     and library.track_updates
     and not exists (
       select 1 from public.user_seen_resource_updates seen
        where seen.user_id = library.user_id and seen.update_id = update_row.id
     );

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
drop trigger if exists user_seen_resource_update_validate on public.user_seen_resource_updates;
create trigger user_seen_resource_update_validate
  before insert on public.user_seen_resource_updates
  for each row execute function public.validate_seen_resource_update();

-- Resolve owner-scoped RESTRICT relationships before auth.users cascades finish account deletion.
create or replace function public.cleanup_deleted_auth_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  delete from public.memos where owner_id = old.id;
  delete from public.collections where owner_id = old.id;
  delete from public.technologies where owner_id = old.id;
  delete from public.categories where owner_id = old.id;
  delete from public.user_resource_library where user_id = old.id or resource_owner_id = old.id;
  delete from public.developer_resources where owner_id = old.id;
  delete from public.developer_resource_categories where owner_id = old.id;
  delete from public.tags where owner_id = old.id;
  return old;
end;
$$;
drop trigger if exists on_auth_user_deleting_memokit on auth.users;
create trigger on_auth_user_deleting_memokit
  before delete on auth.users
  for each row execute function public.cleanup_deleted_auth_user();

revoke all on function public.validate_resource_category_link() from public, anon, authenticated;
revoke all on function public.validate_user_resource_link() from public, anon, authenticated;
revoke all on function public.validate_seen_resource_update() from public, anon, authenticated;
revoke all on function public.cleanup_deleted_auth_user() from public, anon, authenticated;

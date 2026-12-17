-- MemoKit core schema: identity, memo organization, memos, favorites and revisions.
-- All timestamps are server-generated; all user-owned rows use auth.users as identity.

do $$ begin
  create type public.memo_type as enum ('COMMAND', 'CODE', 'CONFIGURATION', 'PROCEDURE', 'NOTE', 'SQL', 'SHORTCUT');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.memo_visibility as enum ('PRIVATE', 'UNLISTED', 'PUBLIC');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.theme_preference as enum ('SYSTEM', 'LIGHT', 'DARK');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.admin_role_type as enum ('SUPER_ADMIN', 'ADMIN', 'MODERATOR');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Développeur' check (char_length(display_name) between 1 and 100),
  username text check (username is null or username ~ '^[A-Za-z0-9_]{3,30}$'),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  bio text check (bio is null or char_length(bio) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists profiles_username_ci_uidx
  on public.profiles (lower(username)) where username is not null;

create table if not exists public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  theme public.theme_preference not null default 'SYSTEM',
  language text not null default 'fr' check (language ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 100),
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.admin_role_type not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint admin_roles_user_role_key unique (user_id, role)
);
create index if not exists admin_roles_user_id_idx on public.admin_roles(user_id);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (description is null or char_length(description) <= 500),
  icon_key text check (icon_key is null or icon_key ~ '^[A-Za-z][A-Za-z0-9]{0,63}$'),
  color text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  is_system boolean not null default false,
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint categories_system_owner_check check (is_system = (owner_id is null)),
  constraint categories_owner_slug_key unique nulls not distinct (owner_id, slug),
  constraint categories_id_owner_key unique (id, owner_id)
);
create index if not exists categories_owner_position_idx on public.categories(owner_id, position) where deleted_at is null;

create table if not exists public.technologies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 1 and 100),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (description is null or char_length(description) <= 1000),
  icon_key text check (icon_key is null or icon_key ~ '^[A-Za-z][A-Za-z0-9]{0,63}$'),
  website_url text check (website_url is null or website_url ~ '^https://'),
  documentation_url text check (documentation_url is null or documentation_url ~ '^https://'),
  is_system boolean not null default false,
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint technologies_system_owner_check check (is_system = (owner_id is null)),
  constraint technologies_owner_slug_key unique nulls not distinct (owner_id, slug),
  constraint technologies_id_owner_key unique (id, owner_id)
);
create index if not exists technologies_category_position_idx on public.technologies(category_id, position) where deleted_at is null;
create index if not exists technologies_owner_position_idx on public.technologies(owner_id, position) where deleted_at is null;

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  technology_id uuid not null references public.technologies(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 1 and 100),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (description is null or char_length(description) <= 1000),
  icon_key text check (icon_key is null or icon_key ~ '^[A-Za-z][A-Za-z0-9]{0,63}$'),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint collections_owner_technology_slug_key unique (owner_id, technology_id, slug),
  constraint collections_id_owner_technology_key unique (id, owner_id, technology_id)
);
create index if not exists collections_owner_technology_position_idx
  on public.collections(owner_id, technology_id, position) where deleted_at is null;

create table if not exists public.memos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  technology_id uuid not null references public.technologies(id) on delete restrict,
  collection_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 2000),
  memo_type public.memo_type not null,
  content text not null default '',
  code_language text check (code_language is null or char_length(code_language) <= 80),
  visibility public.memo_visibility not null default 'PRIVATE',
  revision integer not null default 1 check (revision >= 1),
  client_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  archived_at timestamptz,
  published_at timestamptz,
  search_vector tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(content, ''))
  ) stored,
  constraint memos_id_owner_key unique (id, owner_id),
  constraint memos_collection_owner_technology_fkey
    foreign key (collection_id, owner_id, technology_id)
    references public.collections(id, owner_id, technology_id) on delete restrict,
  constraint memos_publication_check check (visibility <> 'PUBLIC' or published_at is not null)
);
create index if not exists memos_owner_updated_idx on public.memos(owner_id, updated_at desc, id) where deleted_at is null;
create index if not exists memos_owner_technology_idx on public.memos(owner_id, technology_id) where deleted_at is null;
create index if not exists memos_owner_type_idx on public.memos(owner_id, memo_type) where deleted_at is null;
create index if not exists memos_search_vector_idx on public.memos using gin(search_vector);
create unique index if not exists memos_owner_client_id_uidx on public.memos(owner_id, client_id) where client_id is not null;
create index if not exists memos_public_published_idx on public.memos(published_at desc) where visibility = 'PUBLIC' and deleted_at is null and archived_at is null;

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 50),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  color text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tags_owner_slug_key unique (owner_id, slug),
  constraint tags_id_owner_key unique (id, owner_id)
);

create table if not exists public.memo_tags (
  memo_id uuid not null,
  tag_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (memo_id, tag_id),
  constraint memo_tags_memo_owner_fkey foreign key (memo_id, owner_id)
    references public.memos(id, owner_id) on delete cascade,
  constraint memo_tags_tag_owner_fkey foreign key (tag_id, owner_id)
    references public.tags(id, owner_id) on delete cascade
);
create index if not exists memo_tags_tag_id_idx on public.memo_tags(tag_id);
create index if not exists memo_tags_owner_idx on public.memo_tags(owner_id, memo_id);

create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  memo_id uuid not null,
  created_at timestamptz not null default now(),
  constraint favorites_owner_memo_key unique (owner_id, memo_id),
  constraint favorites_memo_owner_fkey foreign key (memo_id, owner_id)
    references public.memos(id, owner_id) on delete cascade
);
create index if not exists favorites_owner_created_idx on public.favorites(owner_id, created_at desc);

create table if not exists public.memo_revisions (
  id uuid primary key default gen_random_uuid(),
  memo_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  revision_number integer not null check (revision_number >= 1),
  title text not null,
  description text,
  content text not null,
  code_language text,
  memo_type public.memo_type not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint memo_revisions_memo_owner_fkey foreign key (memo_id, owner_id)
    references public.memos(id, owner_id) on delete cascade,
  constraint memo_revisions_memo_revision_key unique (memo_id, revision_number)
);
create index if not exists memo_revisions_owner_memo_idx on public.memo_revisions(owner_id, memo_id, revision_number desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Développeur'
  );

  insert into public.profiles (id, display_name)
  values (new.id, left(v_display_name, 100))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_memokit on auth.users;
create trigger on_auth_user_created_memokit
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Backfill Auth users that predate these migrations; signup trigger covers later users.
insert into public.profiles (id, display_name)
select
  u.id,
  left(coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'Développeur'
  ), 100)
from auth.users u
on conflict (id) do nothing;

insert into public.user_preferences (user_id)
select u.id from auth.users u
on conflict (user_id) do nothing;

create or replace function public.validate_technology_category()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_category_owner uuid;
  v_category_active boolean;
  v_category_deleted_at timestamptz;
begin
  select c.owner_id, c.is_active, c.deleted_at
    into v_category_owner, v_category_active, v_category_deleted_at
    from public.categories c where c.id = new.category_id;

  if not found or not v_category_active or v_category_deleted_at is not null then
    raise exception using errcode = '23503', message = 'Category is unavailable.';
  end if;

  if v_category_owner is not null and v_category_owner is distinct from new.owner_id then
    raise exception using errcode = '23514', message = 'Technology and category must share an owner scope.';
  end if;

  if (new.owner_id is null) <> (new.is_system) then
    raise exception using errcode = '23514', message = 'System technologies must be global; personal technologies must have an owner.';
  end if;

  return new;
end;
$$;
drop trigger if exists technologies_validate_category on public.technologies;
create trigger technologies_validate_category
  before insert or update of owner_id, category_id, is_system on public.technologies
  for each row execute function public.validate_technology_category();

create or replace function public.validate_collection_technology()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_technology_owner uuid;
  v_technology_active boolean;
  v_technology_deleted_at timestamptz;
begin
  select t.owner_id, t.is_active, t.deleted_at
    into v_technology_owner, v_technology_active, v_technology_deleted_at
    from public.technologies t where t.id = new.technology_id;

  if not found or not v_technology_active or v_technology_deleted_at is not null then
    raise exception using errcode = '23503', message = 'Technology is unavailable.';
  end if;

  if v_technology_owner is not null and v_technology_owner is distinct from new.owner_id then
    raise exception using errcode = '23514', message = 'Collection must belong to the technology owner.';
  end if;

  return new;
end;
$$;
drop trigger if exists collections_validate_technology on public.collections;
create trigger collections_validate_technology
  before insert or update of owner_id, technology_id on public.collections
  for each row execute function public.validate_collection_technology();

create or replace function public.validate_memo_technology()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_technology_owner uuid;
  v_technology_active boolean;
  v_technology_deleted_at timestamptz;
begin
  select t.owner_id, t.is_active, t.deleted_at
    into v_technology_owner, v_technology_active, v_technology_deleted_at
    from public.technologies t where t.id = new.technology_id;

  if not found or not v_technology_active or v_technology_deleted_at is not null then
    raise exception using errcode = '23503', message = 'Technology is unavailable.';
  end if;

  if v_technology_owner is not null and v_technology_owner is distinct from new.owner_id then
    raise exception using errcode = '23514', message = 'Memo must use an official technology or one owned by the memo owner.';
  end if;

  return new;
end;
$$;
drop trigger if exists memos_validate_technology on public.memos;
create trigger memos_validate_technology
  before insert or update of owner_id, technology_id on public.memos
  for each row execute function public.validate_memo_technology();

create or replace function public.retain_memo_revision()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if new.id is distinct from old.id
     or new.owner_id is distinct from old.owner_id
     or new.created_at is distinct from old.created_at
     or new.client_id is distinct from old.client_id then
    raise exception using errcode = '23514', message = 'Memo id, owner, creation time and client id are immutable.';
  end if;

  if (to_jsonb(new) - 'revision' - 'updated_at' - 'search_vector')
       is distinct from (to_jsonb(old) - 'revision' - 'updated_at' - 'search_vector') then
    insert into public.memo_revisions (
      memo_id, owner_id, revision_number, title, description, content,
      code_language, memo_type, created_by, created_at
    ) values (
      old.id, old.owner_id, old.revision, old.title, old.description, old.content,
      old.code_language, old.memo_type, coalesce(auth.uid(), old.owner_id), statement_timestamp()
    ) on conflict (memo_id, revision_number) do nothing;

    new.revision := old.revision + 1;
    new.updated_at := statement_timestamp();
  else
    new.revision := old.revision;
    new.updated_at := old.updated_at;
  end if;

  return new;
end;
$$;
drop trigger if exists memos_retain_revision on public.memos;
create trigger memos_retain_revision
  before update on public.memos
  for each row execute function public.retain_memo_revision();

do $$
declare
  v_table text;
begin
  foreach v_table in array array['profiles', 'user_preferences', 'categories', 'technologies', 'collections', 'tags'] loop
    execute format('drop trigger if exists %I on public.%I', v_table || '_set_updated_at', v_table);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', v_table || '_set_updated_at', v_table);
  end loop;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.validate_technology_category() from public, anon, authenticated;
revoke all on function public.validate_collection_technology() from public, anon, authenticated;
revoke all on function public.validate_memo_technology() from public, anon, authenticated;
revoke all on function public.retain_memo_revision() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

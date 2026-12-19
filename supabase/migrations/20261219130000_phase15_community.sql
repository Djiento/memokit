-- MemoKit Phase 15: additive public sharing and community interactions.

create extension if not exists pgcrypto with schema extensions;

do $$ begin
  create type public.community_report_type as enum (
    'SPAM',
    'CONTENU_INAPPROPRIE',
    'CONTENU_TROMPEUR',
    'VIOLATION_DROITS',
    'AUTRE'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.community_report_status as enum ('OUVERT', 'EN_COURS', 'TRAITE', 'REJETE');
exception when duplicate_object then null; end $$;

alter table public.profiles
  add column if not exists public_profile_enabled boolean not null default false,
  add column if not exists public_join_date boolean not null default false,
  add column if not exists public_technologies boolean not null default false;

create table if not exists public.memo_share_links (
  id uuid primary key default gen_random_uuid(),
  memo_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default statement_timestamp(),
  revoked_at timestamptz,
  last_used_at timestamptz,
  constraint memo_share_links_memo_owner_fkey
    foreign key (memo_id, owner_id) references public.memos(id, owner_id) on delete cascade
);
create unique index if not exists memo_share_links_active_memo_uidx
  on public.memo_share_links(memo_id) where revoked_at is null;
create index if not exists memo_share_links_hash_idx
  on public.memo_share_links(token_hash) where revoked_at is null;

create table if not exists public.memo_likes (
  memo_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default statement_timestamp(),
  primary key (memo_id, user_id),
  foreign key (memo_id) references public.memos(id) on delete cascade
);
create index if not exists memo_likes_memo_created_idx
  on public.memo_likes(memo_id, created_at desc);

create table if not exists public.memo_comments (
  id uuid primary key default gen_random_uuid(),
  memo_id uuid not null,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  deleted_at timestamptz,
  foreign key (memo_id) references public.memos(id) on delete cascade
);
create index if not exists memo_comments_memo_created_idx
  on public.memo_comments(memo_id, created_at desc) where deleted_at is null;

create table if not exists public.community_saved_memos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  memo_id uuid not null,
  created_at timestamptz not null default statement_timestamp(),
  constraint community_saved_memos_user_memo_key unique (user_id, memo_id),
  foreign key (memo_id) references public.memos(id) on delete cascade
);
create index if not exists community_saved_memos_user_created_idx
  on public.community_saved_memos(user_id, created_at desc);

create table if not exists public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  memo_id uuid,
  comment_id uuid,
  report_type public.community_report_type not null,
  description text check (description is null or char_length(trim(description)) <= 1000),
  status public.community_report_status not null default 'OUVERT',
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint community_reports_target_check check (
    (memo_id is not null and comment_id is null)
    or (memo_id is null and comment_id is not null)
  ),
  foreign key (memo_id) references public.memos(id) on delete cascade,
  foreign key (comment_id) references public.memo_comments(id) on delete cascade
);
create unique index if not exists community_reports_active_memo_uidx
  on public.community_reports(reporter_id, memo_id)
  where memo_id is not null and status in ('OUVERT', 'EN_COURS');
create unique index if not exists community_reports_active_comment_uidx
  on public.community_reports(reporter_id, comment_id)
  where comment_id is not null and status in ('OUVERT', 'EN_COURS');
create index if not exists community_reports_status_created_idx
  on public.community_reports(status, created_at desc);

alter table public.memo_share_links enable row level security;
alter table public.memo_likes enable row level security;
alter table public.memo_comments enable row level security;
alter table public.community_saved_memos enable row level security;
alter table public.community_reports enable row level security;

drop policy if exists profiles_select_public on public.profiles;
revoke select on public.profiles from public, anon;

drop policy if exists memo_share_links_owner on public.memo_share_links;
create policy memo_share_links_owner on public.memo_share_links for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists memo_likes_select_public on public.memo_likes;
drop policy if exists memo_likes_select_own on public.memo_likes;
create policy memo_likes_select_own on public.memo_likes for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists memo_likes_insert_own on public.memo_likes;
drop policy if exists memo_likes_delete_own on public.memo_likes;

drop policy if exists memo_comments_select_public on public.memo_comments;
create policy memo_comments_select_public on public.memo_comments for select to anon, authenticated
  using (deleted_at is null and exists (
    select 1 from public.memos m
    where m.id = memo_id and m.visibility = 'PUBLIC'
      and m.published_at is not null and m.deleted_at is null and m.archived_at is null
  ));
drop policy if exists memo_comments_insert_own on public.memo_comments;
drop policy if exists memo_comments_update_own on public.memo_comments;
drop policy if exists memo_comments_delete_own on public.memo_comments;

drop policy if exists community_saved_memos_select_own on public.community_saved_memos;
create policy community_saved_memos_select_own on public.community_saved_memos for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists community_saved_memos_insert_own on public.community_saved_memos;
drop policy if exists community_saved_memos_delete_own on public.community_saved_memos;

drop policy if exists community_reports_select_own on public.community_reports;
create policy community_reports_select_own on public.community_reports for select to authenticated
  using (reporter_id = (select auth.uid()));
drop policy if exists community_reports_insert_own on public.community_reports;

revoke all on public.memo_share_links, public.memo_likes, public.memo_comments,
  public.community_saved_memos, public.community_reports
  from public, anon, authenticated;
grant select on public.memo_likes to authenticated;
grant select on public.community_saved_memos to authenticated;
grant select on public.community_reports to authenticated;

create or replace function public.community_search_memos(
  p_query text default null,
  p_type public.memo_type default null,
  p_category_id uuid default null,
  p_technology_id uuid default null,
  p_tag text default null,
  p_author text default null,
  p_sort text default 'recent',
  p_page integer default 1,
  p_page_size integer default 20
)
returns table (
  memo_id uuid,
  title text,
  description text,
  memo_type public.memo_type,
  code_language text,
  published_at timestamptz,
  updated_at timestamptz,
  author_name text,
  author_username text,
  technology_name text,
  category_name text,
  tags jsonb,
  like_count bigint,
  comment_count bigint,
  total_count bigint
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with filtered as (
    select m.*
    from public.memos m
    where m.visibility = 'PUBLIC'
      and m.published_at is not null
      and m.deleted_at is null
      and m.archived_at is null
      and (p_type is null or m.memo_type = p_type)
      and (p_technology_id is null or m.technology_id = p_technology_id)
      and (p_category_id is null or exists (
        select 1 from public.technologies t
        where t.id = m.technology_id and t.category_id = p_category_id
      ))
      and (p_query is null or btrim(p_query) = '' or
        m.search_vector @@ websearch_to_tsquery('simple', p_query)
        or m.title ilike '%' || btrim(p_query) || '%'
        or coalesce(m.description, '') ilike '%' || btrim(p_query) || '%')
      and (p_tag is null or btrim(p_tag) = '' or exists (
        select 1 from public.memo_tags mt
        join public.tags tg on tg.id = mt.tag_id
        where mt.memo_id = m.id
          and (tg.slug ilike '%' || btrim(p_tag) || '%' or tg.name ilike '%' || btrim(p_tag) || '%')
      ))
      and (p_author is null or btrim(p_author) = '' or exists (
        select 1 from public.profiles p
        where p.id = m.owner_id and p.public_profile_enabled
          and (p.display_name ilike '%' || btrim(p_author) || '%' or p.username ilike '%' || btrim(p_author) || '%')
      ))
  ),
  enriched as (
    select f.*,
      (select count(*) from public.memo_likes l where l.memo_id = f.id) as like_count,
      (select count(*) from public.memo_comments c where c.memo_id = f.id and c.deleted_at is null) as comment_count,
      coalesce((select p.display_name from public.profiles p where p.id = f.owner_id and p.public_profile_enabled), 'Contributeur MemoKit') as author_name,
      (select p.username from public.profiles p where p.id = f.owner_id and p.public_profile_enabled) as author_username,
      (select t.name from public.technologies t where t.id = f.technology_id) as technology_name,
      (select c.name from public.categories c
       where c.id = (select t.category_id from public.technologies t where t.id = f.technology_id)) as category_name,
      coalesce((
        select jsonb_agg(jsonb_build_object('name', tg.name, 'slug', tg.slug, 'color', tg.color) order by tg.slug)
        from public.memo_tags mt join public.tags tg on tg.id = mt.tag_id
        where mt.memo_id = f.id
      ), '[]'::jsonb) as tags,
      count(*) over () as total_count
    from filtered f
  )
  select
    e.id, e.title, e.description, e.memo_type, e.code_language,
    e.published_at, e.updated_at, e.author_name, e.author_username,
    e.technology_name, e.category_name, e.tags, e.like_count, e.comment_count, e.total_count
  from enriched e
  order by
    case when p_sort = 'popular' then e.like_count end desc nulls last,
    case when p_sort = 'updated' then e.updated_at end desc nulls last,
    e.published_at desc,
    e.id
  offset (least(greatest(coalesce(p_page, 1), 1), 10000)::bigint - 1)
    * least(greatest(coalesce(p_page_size, 20), 1), 100)
  limit least(greatest(coalesce(p_page_size, 20), 1), 100);
$$;

create or replace function public.community_get_public_memo(p_memo_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'id', m.id,
    'title', m.title,
    'description', m.description,
    'memo_type', m.memo_type,
    'content', m.content,
    'code_language', m.code_language,
    'published_at', m.published_at,
    'updated_at', m.updated_at,
    'author_name', case when p.public_profile_enabled then p.display_name else 'Contributeur MemoKit' end,
    'author_username', case when p.public_profile_enabled then p.username else null end,
    'author_avatar_url', case when p.public_profile_enabled then p.avatar_url else null end,
    'technology', (select jsonb_build_object('id', t.id, 'name', t.name) from public.technologies t where t.id = m.technology_id),
    'category', (select jsonb_build_object(
      'id', c.id, 'name', c.name
    ) from public.categories c
     where c.id = (select t.category_id from public.technologies t where t.id = m.technology_id)),
    'tags', coalesce((
      select jsonb_agg(jsonb_build_object('name', tg.name, 'slug', tg.slug, 'color', tg.color) order by tg.slug)
      from public.memo_tags mt join public.tags tg on tg.id = mt.tag_id
      where mt.memo_id = m.id
    ), '[]'::jsonb),
    'like_count', (select count(*) from public.memo_likes l where l.memo_id = m.id),
    'comment_count', (select count(*) from public.memo_comments c where c.memo_id = m.id and c.deleted_at is null)
  )
  from public.memos m
  left join public.profiles p on p.id = m.owner_id
  where m.id = p_memo_id
    and m.visibility = 'PUBLIC'
    and m.published_at is not null
    and m.deleted_at is null
    and m.archived_at is null;
$$;

create or replace function public.community_create_unlisted_share(p_memo_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions
as $$
declare
  v_owner uuid := auth.uid();
  v_token text;
begin
  if v_owner is null then
    raise exception using errcode = '28000', message = 'Authentication required.';
  end if;
  if not exists (
    select 1 from public.memos m
    where m.id = p_memo_id and m.owner_id = v_owner and m.deleted_at is null
  ) then
    raise exception using errcode = '42501', message = 'Memo not owned by caller.';
  end if;

  update public.memo_share_links
     set revoked_at = statement_timestamp()
   where memo_id = p_memo_id and owner_id = v_owner and revoked_at is null;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.memo_share_links(memo_id, owner_id, token_hash)
  values (p_memo_id, v_owner, encode(digest(v_token, 'sha256'), 'hex'));

  update public.memos
     set visibility = 'UNLISTED', published_at = null, updated_at = statement_timestamp()
   where id = p_memo_id and owner_id = v_owner;

  return v_token;
end;
$$;

create or replace function public.community_revoke_unlisted_share(p_memo_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_owner uuid := auth.uid();
begin
  if v_owner is null then return false; end if;
  update public.memo_share_links
     set revoked_at = statement_timestamp()
   where memo_id = p_memo_id and owner_id = v_owner and revoked_at is null;
  update public.memos
     set visibility = 'PRIVATE', published_at = null, updated_at = statement_timestamp()
   where id = p_memo_id and owner_id = v_owner and deleted_at is null;
  return found;
end;
$$;

create or replace function public.community_get_unlisted_memo(p_memo_id uuid, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_hash text;
  v_result jsonb;
begin
  if p_memo_id is null or p_token is null or char_length(p_token) != 64 then
    return null;
  end if;
  v_hash := encode(digest(p_token, 'sha256'), 'hex');
  if not exists (
    select 1 from public.memo_share_links l
    join public.memos m on m.id = l.memo_id and m.owner_id = l.owner_id
    where l.memo_id = p_memo_id
      and l.token_hash = v_hash
      and l.revoked_at is null
      and m.visibility = 'UNLISTED'
      and m.deleted_at is null
      and m.archived_at is null
  ) then
    return null;
  end if;

  select jsonb_build_object(
    'id', m.id,
    'title', m.title,
    'description', m.description,
    'memo_type', m.memo_type,
    'content', m.content,
    'code_language', m.code_language,
    'updated_at', m.updated_at,
    'technology', (select jsonb_build_object('id', t.id, 'name', t.name) from public.technologies t where t.id = m.technology_id),
    'category', (select jsonb_build_object('id', c.id, 'name', c.name)
      from public.categories c where c.id = (select t.category_id from public.technologies t where t.id = m.technology_id)),
    'tags', coalesce((
      select jsonb_agg(jsonb_build_object('name', tg.name, 'slug', tg.slug, 'color', tg.color) order by tg.slug)
      from public.memo_tags mt join public.tags tg on tg.id = mt.tag_id
      where mt.memo_id = m.id
    ), '[]'::jsonb),
    'unlisted', true
  )
  into v_result
  from public.memos m
  where m.id = p_memo_id;
  return v_result;
end;
$$;

create or replace function public.community_toggle_like(p_memo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_liked boolean;
  v_count bigint;
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Authentication required.';
  end if;
  perform 1 from public.memos m
   where m.id = p_memo_id and m.visibility = 'PUBLIC'
     and m.published_at is not null and m.deleted_at is null and m.archived_at is null
   for share;
  if not found then
    raise exception using errcode = 'P0002', message = 'Public memo not found.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user::text || ':' || p_memo_id::text, 0)
  );
  if exists (select 1 from public.memo_likes l where l.memo_id = p_memo_id and l.user_id = v_user) then
    delete from public.memo_likes where memo_id = p_memo_id and user_id = v_user;
    v_liked := false;
  else
    insert into public.memo_likes(memo_id, user_id) values (p_memo_id, v_user)
      on conflict (memo_id, user_id) do nothing;
    v_liked := true;
  end if;
  select count(*) into v_count from public.memo_likes where memo_id = p_memo_id;
  return jsonb_build_object('liked', v_liked, 'like_count', v_count);
end;
$$;

create or replace function public.community_add_comment(p_memo_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'Authentication required.'; end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception using errcode = '22023', message = 'Comment length must be between 1 and 2000 characters.';
  end if;
  perform 1 from public.memos m
   where m.id = p_memo_id and m.visibility = 'PUBLIC'
     and m.published_at is not null and m.deleted_at is null and m.archived_at is null
   for share;
  if not found then
    raise exception using errcode = 'P0002', message = 'Public memo not found.';
  end if;
  insert into public.memo_comments(memo_id, author_id, body)
  values (p_memo_id, v_user, v_body)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.community_update_comment(p_comment_id uuid, p_body text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_user is null then return false; end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception using errcode = '22023', message = 'Comment length must be between 1 and 2000 characters.';
  end if;
  update public.memo_comments
     set body = v_body, updated_at = statement_timestamp()
   where id = p_comment_id and author_id = v_user and deleted_at is null
     and exists (
       select 1 from public.memos m
       where m.id = public.memo_comments.memo_id
         and m.visibility = 'PUBLIC'
         and m.published_at is not null
         and m.deleted_at is null
         and m.archived_at is null
     );
  return found;
end;
$$;

create or replace function public.community_delete_comment(p_comment_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then return false; end if;
  update public.memo_comments
     set deleted_at = statement_timestamp(), updated_at = statement_timestamp()
   where id = p_comment_id and author_id = v_user and deleted_at is null;
  return found;
end;
$$;

create or replace function public.community_toggle_saved(p_memo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_saved boolean;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'Authentication required.'; end if;
  perform 1 from public.memos m
   where m.id = p_memo_id and m.visibility = 'PUBLIC'
     and m.published_at is not null and m.deleted_at is null and m.archived_at is null
   for share;
  if not found then
    raise exception using errcode = 'P0002', message = 'Public memo not found.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user::text || ':' || p_memo_id::text, 0)
  );
  if exists (select 1 from public.community_saved_memos s where s.user_id = v_user and s.memo_id = p_memo_id) then
    delete from public.community_saved_memos where user_id = v_user and memo_id = p_memo_id;
    v_saved := false;
  else
    insert into public.community_saved_memos(user_id, memo_id) values (v_user, p_memo_id)
      on conflict (user_id, memo_id) do nothing;
    v_saved := true;
  end if;
  return jsonb_build_object('saved', v_saved);
end;
$$;

create or replace function public.community_add_report(
  p_memo_id uuid,
  p_comment_id uuid,
  p_report_type public.community_report_type,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then raise exception using errcode = '28000', message = 'Authentication required.'; end if;
  if (p_memo_id is null) = (p_comment_id is null) then
    raise exception using errcode = '22023', message = 'Exactly one report target is required.';
  end if;
  if p_memo_id is not null then
    perform 1 from public.memos m
     where m.id = p_memo_id and m.visibility = 'PUBLIC'
       and m.published_at is not null and m.deleted_at is null and m.archived_at is null
     for share;
    if not found then
      raise exception using errcode = 'P0002', message = 'Public memo not found.';
    end if;
  end if;
  if p_comment_id is not null then
    perform 1 from public.memo_comments c
    join public.memos m on m.id = c.memo_id
     where c.id = p_comment_id and c.deleted_at is null and m.visibility = 'PUBLIC'
       and m.published_at is not null and m.deleted_at is null and m.archived_at is null
     for share of c, m;
    if not found then
      raise exception using errcode = 'P0002', message = 'Public comment not found.';
    end if;
  end if;
  if p_memo_id is not null and exists (
    select 1 from public.community_reports r
    where r.reporter_id = v_user and r.memo_id = p_memo_id
      and r.status in ('OUVERT', 'EN_COURS')
  ) then
    raise exception using errcode = '23505', message = 'This content already has an active report.';
  end if;
  if p_comment_id is not null and exists (
    select 1 from public.community_reports r
    where r.reporter_id = v_user and r.comment_id = p_comment_id
      and r.status in ('OUVERT', 'EN_COURS')
  ) then
    raise exception using errcode = '23505', message = 'This content already has an active report.';
  end if;
  insert into public.community_reports(reporter_id, memo_id, comment_id, report_type, description)
  values (v_user, p_memo_id, p_comment_id, p_report_type, nullif(btrim(coalesce(p_description, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.community_get_profile(p_username text)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'display_name', p.display_name,
    'username', p.username,
    'bio', p.bio,
    'avatar_url', p.avatar_url,
    'created_at', case when p.public_join_date then p.created_at else null end,
    'publications', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'title', m.title,
        'description', m.description,
        'memo_type', m.memo_type,
        'published_at', m.published_at,
        'updated_at', m.updated_at
      ) order by m.published_at desc)
      from public.memos m
      where m.owner_id = p.id and m.visibility = 'PUBLIC'
        and m.published_at is not null and m.deleted_at is null and m.archived_at is null
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.public_profile_enabled
    and p.username is not null
    and lower(p.username) = lower(btrim(p_username));
$$;

create or replace function public.community_get_comments(p_memo_id uuid, p_limit integer default 50, p_offset integer default 0)
returns table (
  comment_id uuid,
  body text,
  created_at timestamptz,
  updated_at timestamptz,
  author_name text,
  author_username text,
  is_mine boolean
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    c.id,
    c.body,
    c.created_at,
    c.updated_at,
    case when p.public_profile_enabled then p.display_name else 'Contributeur MemoKit' end,
    case when p.public_profile_enabled then p.username else null end,
    coalesce(auth.uid() = c.author_id, false)
  from public.memo_comments c
  join public.memos m on m.id = c.memo_id
  left join public.profiles p on p.id = c.author_id
  where c.memo_id = p_memo_id
    and c.deleted_at is null
    and m.visibility = 'PUBLIC'
    and m.published_at is not null
    and m.deleted_at is null
    and m.archived_at is null
  order by c.created_at asc
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke all on function public.community_search_memos(text, public.memo_type, uuid, uuid, text, text, text, integer, integer) from public;
revoke all on function public.community_get_public_memo(uuid) from public;
revoke all on function public.community_create_unlisted_share(uuid) from public;
revoke all on function public.community_revoke_unlisted_share(uuid) from public;
revoke all on function public.community_get_unlisted_memo(uuid, text) from public;
revoke all on function public.community_toggle_like(uuid) from public;
revoke all on function public.community_add_comment(uuid, text) from public;
revoke all on function public.community_update_comment(uuid, text) from public;
revoke all on function public.community_delete_comment(uuid) from public;
revoke all on function public.community_toggle_saved(uuid) from public;
revoke all on function public.community_add_report(uuid, uuid, public.community_report_type, text) from public;
revoke all on function public.community_get_profile(text) from public;
revoke all on function public.community_get_comments(uuid, integer, integer) from public;

grant execute on function public.community_search_memos(text, public.memo_type, uuid, uuid, text, text, text, integer, integer) to anon, authenticated;
grant execute on function public.community_get_public_memo(uuid) to anon, authenticated;
grant execute on function public.community_get_unlisted_memo(uuid, text) to anon, authenticated;
grant execute on function public.community_get_profile(text) to anon, authenticated;
grant execute on function public.community_get_comments(uuid, integer, integer) to anon, authenticated;
grant execute on function public.community_create_unlisted_share(uuid),
  public.community_revoke_unlisted_share(uuid),
  public.community_toggle_like(uuid),
  public.community_add_comment(uuid, text),
  public.community_update_comment(uuid, text),
  public.community_delete_comment(uuid),
  public.community_toggle_saved(uuid),
  public.community_add_report(uuid, uuid, public.community_report_type, text)
  to authenticated;

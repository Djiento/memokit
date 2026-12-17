create table if not exists public.user_recent_memos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  memo_id uuid not null,
  last_viewed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint user_recent_memos_user_memo_key unique (user_id, memo_id),
  constraint user_recent_memos_memo_owner_fkey
    foreign key (memo_id, user_id)
    references public.memos(id, owner_id)
    on delete cascade
);

create index if not exists user_recent_memos_user_viewed_idx
  on public.user_recent_memos(user_id, last_viewed_at desc, memo_id);

create index if not exists memos_owner_created_idx
  on public.memos(owner_id, created_at desc, id)
  where deleted_at is null;

create index if not exists memos_owner_collection_idx
  on public.memos(owner_id, collection_id, updated_at desc, id)
  where deleted_at is null;

create index if not exists memo_tags_owner_tag_memo_idx
  on public.memo_tags(owner_id, tag_id, memo_id);

alter table public.user_recent_memos enable row level security;

create policy user_recent_memos_select_own
  on public.user_recent_memos for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_recent_memos_insert_own
  on public.user_recent_memos for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy user_recent_memos_update_own
  on public.user_recent_memos for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table public.user_recent_memos from public, anon, authenticated;
grant select, insert, update on public.user_recent_memos to authenticated;

create or replace function public.record_memo_view(p_memo_id uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.user_recent_memos (user_id, memo_id, last_viewed_at)
  select auth.uid(), m.id, statement_timestamp()
  from public.memos as m
  where auth.uid() is not null
    and m.id = p_memo_id
    and m.owner_id = auth.uid()
    and m.deleted_at is null
  on conflict (user_id, memo_id) do update
    set last_viewed_at = excluded.last_viewed_at
    where public.user_recent_memos.last_viewed_at
      < excluded.last_viewed_at - interval '1 minute';
$$;

revoke all on function public.record_memo_view(uuid) from public, anon;
grant execute on function public.record_memo_view(uuid) to authenticated;

create or replace function public.search_user_memos(
  p_query text,
  p_type public.memo_type,
  p_category_id uuid,
  p_technology_id uuid,
  p_collection_id uuid,
  p_visibility public.memo_visibility,
  p_tag_ids uuid[],
  p_favorites_only boolean,
  p_created_from date,
  p_created_to date,
  p_updated_from date,
  p_updated_to date,
  p_sort text,
  p_direction text
)
returns setof public.memos
language sql
stable
set search_path = ''
as $$
  select m.*
  from public.memos as m
  left join public.favorites as f
    on f.memo_id = m.id and f.owner_id = auth.uid()
  left join public.user_recent_memos as r
    on r.memo_id = m.id and r.user_id = auth.uid()
  where auth.uid() is not null
    and m.owner_id = auth.uid()
    and m.deleted_at is null
    and (p_type is null or m.memo_type = p_type)
    and (p_technology_id is null or m.technology_id = p_technology_id)
    and (p_collection_id is null or m.collection_id = p_collection_id)
    and (p_visibility is null or m.visibility = p_visibility)
    and (
      p_category_id is null
      or exists (
        select 1
        from public.technologies as t
        join public.categories as c on c.id = t.category_id
        where t.id = m.technology_id
          and t.category_id = p_category_id
          and t.is_active
          and t.deleted_at is null
          and c.is_active
          and c.deleted_at is null
      )
    )
    and (
      coalesce(cardinality(p_tag_ids), 0) = 0
      or exists (
        select 1
        from public.memo_tags as mt
        where mt.memo_id = m.id
          and mt.owner_id = auth.uid()
          and mt.tag_id = any (p_tag_ids)
      )
    )
    and (not p_favorites_only or f.memo_id is not null)
    and (p_created_from is null or m.created_at >= p_created_from)
    and (p_created_to is null or m.created_at < p_created_to + 1)
    and (p_updated_from is null or m.updated_at >= p_updated_from)
    and (p_updated_to is null or m.updated_at < p_updated_to + 1)
    and (
      nullif(pg_catalog.btrim(p_query), '') is null
      or m.search_vector @@ pg_catalog.websearch_to_tsquery('simple', p_query)
      or exists (
        select 1
        from public.memo_tags as mt
        join public.tags as tg on tg.id = mt.tag_id and tg.owner_id = mt.owner_id
        where mt.memo_id = m.id
          and mt.owner_id = auth.uid()
          and pg_catalog.strpos(pg_catalog.lower(tg.name), pg_catalog.lower(p_query)) > 0
      )
      or exists (
        select 1
        from public.technologies as t
        where t.id = m.technology_id
          and pg_catalog.strpos(pg_catalog.lower(t.name), pg_catalog.lower(p_query)) > 0
      )
    )
  order by
    case when p_sort = 'title' and p_direction = 'asc' then pg_catalog.lower(m.title) end asc nulls last,
    case when p_sort = 'title' and p_direction = 'desc' then pg_catalog.lower(m.title) end desc nulls last,
    case when p_sort = 'created' and p_direction = 'asc' then m.created_at end asc nulls last,
    case when p_sort = 'created' and p_direction = 'desc' then m.created_at end desc nulls last,
    case when p_sort = 'favorited' and p_direction = 'asc' then f.created_at end asc nulls last,
    case when p_sort = 'favorited' and p_direction = 'desc' then f.created_at end desc nulls last,
    case when p_sort = 'viewed' and p_direction = 'asc' then r.last_viewed_at end asc nulls last,
    case when p_sort = 'viewed' and p_direction = 'desc' then r.last_viewed_at end desc nulls last,
    case when p_sort = 'updated' and p_direction = 'asc' then m.updated_at end asc nulls last,
    case when p_sort = 'updated' and p_direction = 'desc' then m.updated_at end desc nulls last,
    m.id asc;
$$;

revoke all on function public.search_user_memos(
  text, public.memo_type, uuid, uuid, uuid, public.memo_visibility, uuid[],
  boolean, date, date, date, date, text, text
) from public, anon;
grant execute on function public.search_user_memos(
  text, public.memo_type, uuid, uuid, uuid, public.memo_visibility, uuid[],
  boolean, date, date, date, date, text, text
) to authenticated;

create or replace function public.search_recent_memos(
  p_query text,
  p_type public.memo_type,
  p_category_id uuid,
  p_technology_id uuid
)
returns table (memo_id uuid, last_viewed_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select r.memo_id, r.last_viewed_at
  from public.user_recent_memos as r
  join public.memos as m on m.id = r.memo_id and m.owner_id = r.user_id
  where auth.uid() is not null
    and r.user_id = auth.uid()
    and m.owner_id = auth.uid()
    and m.deleted_at is null
    and (p_type is null or m.memo_type = p_type)
    and (p_technology_id is null or m.technology_id = p_technology_id)
    and (
      p_category_id is null
      or exists (
        select 1
        from public.technologies as t
        join public.categories as c on c.id = t.category_id
        where t.id = m.technology_id
          and t.category_id = p_category_id
          and t.is_active
          and t.deleted_at is null
          and c.is_active
          and c.deleted_at is null
      )
    )
    and (
      nullif(pg_catalog.btrim(p_query), '') is null
      or m.search_vector @@ pg_catalog.websearch_to_tsquery('simple', p_query)
      or exists (
        select 1
        from public.memo_tags as mt
        join public.tags as tg on tg.id = mt.tag_id and tg.owner_id = mt.owner_id
        where mt.memo_id = m.id
          and mt.owner_id = auth.uid()
          and pg_catalog.strpos(pg_catalog.lower(tg.name), pg_catalog.lower(p_query)) > 0
      )
      or exists (
        select 1
        from public.technologies as t
        where t.id = m.technology_id
          and pg_catalog.strpos(pg_catalog.lower(t.name), pg_catalog.lower(p_query)) > 0
      )
    )
  order by r.last_viewed_at desc, r.memo_id asc;
$$;

revoke all on function public.search_recent_memos(text, public.memo_type, uuid, uuid) from public, anon;
grant execute on function public.search_recent_memos(text, public.memo_type, uuid, uuid) to authenticated;

create or replace function public.list_user_tags(p_query text)
returns table (
  tag_id uuid,
  name text,
  slug text,
  color text,
  created_at timestamptz,
  memo_count bigint
)
language sql
stable
set search_path = ''
as $$
  select t.id, t.name, t.slug, t.color, t.created_at, pg_catalog.count(m.id)::bigint
  from public.tags as t
  left join public.memo_tags as mt
    on mt.tag_id = t.id and mt.owner_id = auth.uid()
  left join public.memos as m
    on m.id = mt.memo_id and m.owner_id = mt.owner_id and m.deleted_at is null
  where auth.uid() is not null
    and t.owner_id = auth.uid()
    and (
      nullif(pg_catalog.btrim(p_query), '') is null
      or pg_catalog.strpos(pg_catalog.lower(t.name), pg_catalog.lower(p_query)) > 0
    )
  group by t.id
  order by pg_catalog.lower(t.name), t.id;
$$;

revoke all on function public.list_user_tags(text) from public, anon;
grant execute on function public.list_user_tags(text) to authenticated;

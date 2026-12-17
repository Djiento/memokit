-- RLS, role checks, system reference data and private attachment storage.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.admin_roles ar
     where ar.user_id = auth.uid()
       and ar.role in ('SUPER_ADMIN'::public.admin_role_type, 'ADMIN'::public.admin_role_type)
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.admin_roles enable row level security;
alter table public.categories enable row level security;
alter table public.technologies enable row level security;
alter table public.collections enable row level security;
alter table public.memos enable row level security;
alter table public.tags enable row level security;
alter table public.memo_tags enable row level security;
alter table public.favorites enable row level security;
alter table public.memo_revisions enable row level security;
alter table public.developer_resource_categories enable row level security;
alter table public.developer_resources enable row level security;
alter table public.developer_resource_category_links enable row level security;
alter table public.user_resource_library enable row level security;
alter table public.resource_updates enable row level security;
alter table public.user_seen_resource_updates enable row level security;
alter table public.memo_attachments enable row level security;

-- Profiles and preferences are private. Profile creation is performed by the auth.users trigger.
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists user_preferences_select_self on public.user_preferences;
create policy user_preferences_select_self on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists user_preferences_insert_self on public.user_preferences;
create policy user_preferences_insert_self on public.user_preferences for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists user_preferences_update_self on public.user_preferences;
create policy user_preferences_update_self on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists admin_roles_select_self_or_admin on public.admin_roles;
create policy admin_roles_select_self_or_admin on public.admin_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
-- Deliberately no client INSERT, UPDATE or DELETE policy on admin_roles.

-- Official categories are globally readable; user-defined categories remain private.
drop policy if exists categories_select_scope on public.categories;
create policy categories_select_scope on public.categories for select to anon, authenticated
  using (
    (owner_id is null and is_system and is_active and deleted_at is null)
    or owner_id = (select auth.uid())
  );
drop policy if exists categories_insert_own on public.categories;
create policy categories_insert_own on public.categories for insert to authenticated
  with check (owner_id = (select auth.uid()) and not is_system);
drop policy if exists categories_update_scope on public.categories;
create policy categories_update_scope on public.categories for update to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and is_system and (select public.is_admin())))
  with check (
    (owner_id = (select auth.uid()) and not is_system)
    or (owner_id is null and is_system and (select public.is_admin()))
  );

drop policy if exists technologies_select_scope on public.technologies;
create policy technologies_select_scope on public.technologies for select to anon, authenticated
  using (
    (owner_id is null and is_system and is_active and deleted_at is null)
    or owner_id = (select auth.uid())
  );
drop policy if exists technologies_insert_own on public.technologies;
create policy technologies_insert_own on public.technologies for insert to authenticated
  with check (owner_id = (select auth.uid()) and not is_system);
drop policy if exists technologies_update_scope on public.technologies;
create policy technologies_update_scope on public.technologies for update to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and is_system and (select public.is_admin())))
  with check (
    (owner_id = (select auth.uid()) and not is_system)
    or (owner_id is null and is_system and (select public.is_admin()))
  );

drop policy if exists collections_select_own on public.collections;
create policy collections_select_own on public.collections for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists collections_insert_own on public.collections;
create policy collections_insert_own on public.collections for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists collections_update_own on public.collections;
create policy collections_update_own on public.collections for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Owners can see all of their rows, including soft-deleted rows for sync. Anonymous and other users see only published PUBLIC memos.
drop policy if exists memos_select_owner_or_public on public.memos;
create policy memos_select_owner_or_public on public.memos for select to anon, authenticated
  using (
    owner_id = (select auth.uid())
    or (
      visibility = 'PUBLIC' and published_at is not null
      and deleted_at is null and archived_at is null
    )
  );
drop policy if exists memos_insert_own on public.memos;
create policy memos_insert_own on public.memos for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists memos_update_own on public.memos;
create policy memos_update_own on public.memos for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
-- No hard-delete policy: client deletions must use deleted_at tombstones.

drop policy if exists tags_select_own on public.tags;
create policy tags_select_own on public.tags for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists tags_insert_own on public.tags;
create policy tags_insert_own on public.tags for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists tags_update_own on public.tags;
create policy tags_update_own on public.tags for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists tags_delete_own on public.tags;
create policy tags_delete_own on public.tags for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists memo_tags_select_own on public.memo_tags;
create policy memo_tags_select_own on public.memo_tags for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists memo_tags_insert_own on public.memo_tags;
create policy memo_tags_insert_own on public.memo_tags for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists memo_tags_delete_own on public.memo_tags;
create policy memo_tags_delete_own on public.memo_tags for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists favorites_select_own on public.favorites;
create policy favorites_select_own on public.favorites for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists favorites_insert_own on public.favorites;
create policy favorites_insert_own on public.favorites for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists favorites_delete_own on public.favorites;
create policy favorites_delete_own on public.favorites for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists memo_revisions_select_own on public.memo_revisions;
create policy memo_revisions_select_own on public.memo_revisions for select to authenticated using (owner_id = (select auth.uid()));
-- Revision rows are written only by the SECURITY DEFINER memo trigger.

drop policy if exists developer_resource_categories_select_scope on public.developer_resource_categories;
create policy developer_resource_categories_select_scope on public.developer_resource_categories for select to anon, authenticated
  using (
    (owner_id is null and is_system)
    or owner_id = (select auth.uid())
  );
drop policy if exists developer_resource_categories_insert_own on public.developer_resource_categories;
create policy developer_resource_categories_insert_own on public.developer_resource_categories for insert to authenticated
  with check (owner_id = (select auth.uid()) and not is_system);
drop policy if exists developer_resource_categories_update_scope on public.developer_resource_categories;
create policy developer_resource_categories_update_scope on public.developer_resource_categories for update to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and is_system and (select public.is_admin())))
  with check (
    (owner_id = (select auth.uid()) and not is_system)
    or (owner_id is null and is_system and (select public.is_admin()))
  );
drop policy if exists developer_resource_categories_delete_own on public.developer_resource_categories;
create policy developer_resource_categories_delete_own on public.developer_resource_categories for delete to authenticated
  using (owner_id = (select auth.uid()) and not is_system);

drop policy if exists developer_resources_select_scope on public.developer_resources;
create policy developer_resources_select_scope on public.developer_resources for select to anon, authenticated
  using (
    (owner_id is null and is_system and is_active and deleted_at is null)
    or owner_id = (select auth.uid())
  );
drop policy if exists developer_resources_insert_own on public.developer_resources;
create policy developer_resources_insert_own on public.developer_resources for insert to authenticated
  with check (owner_id = (select auth.uid()) and not is_system);
drop policy if exists developer_resources_update_scope on public.developer_resources;
create policy developer_resources_update_scope on public.developer_resources for update to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and is_system and (select public.is_admin())))
  with check (
    (owner_id = (select auth.uid()) and not is_system)
    or (owner_id is null and is_system and (select public.is_admin()))
  );

drop policy if exists developer_resource_category_links_select_scope on public.developer_resource_category_links;
create policy developer_resource_category_links_select_scope on public.developer_resource_category_links for select to anon, authenticated
  using (
    exists (
      select 1 from public.developer_resources r
       where r.id = resource_id
         and ((r.owner_id is null and r.is_system and r.is_active and r.deleted_at is null) or r.owner_id = (select auth.uid()))
    )
  );
drop policy if exists developer_resource_category_links_insert_scope on public.developer_resource_category_links;
create policy developer_resource_category_links_insert_scope on public.developer_resource_category_links for insert to authenticated
  with check (
    exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id = (select auth.uid()) and not r.is_system)
    and exists (select 1 from public.developer_resource_categories c where c.id = category_id and (c.owner_id is null or c.owner_id = (select auth.uid())))
  );
drop policy if exists developer_resource_category_links_delete_scope on public.developer_resource_category_links;
create policy developer_resource_category_links_delete_scope on public.developer_resource_category_links for delete to authenticated
  using (exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id = (select auth.uid())));

drop policy if exists user_resource_library_select_own on public.user_resource_library;
create policy user_resource_library_select_own on public.user_resource_library for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists user_resource_library_insert_own on public.user_resource_library;
create policy user_resource_library_insert_own on public.user_resource_library for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists user_resource_library_update_own on public.user_resource_library;
create policy user_resource_library_update_own on public.user_resource_library for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists resource_updates_select_visible_resource on public.resource_updates;
create policy resource_updates_select_visible_resource on public.resource_updates for select to anon, authenticated
  using (
    exists (
      select 1 from public.developer_resources r
       where r.id = resource_id
         and (
           (r.owner_id is null and r.is_system and r.is_active and r.deleted_at is null)
           or r.owner_id = (select auth.uid())
         )
    )
  );
drop policy if exists resource_updates_insert_owner_or_admin on public.resource_updates;
create policy resource_updates_insert_owner_or_admin on public.resource_updates for insert to authenticated
  with check (
    exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id = (select auth.uid()))
    or (
      (select public.is_admin())
      and exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id is null and r.is_system)
    )
  );
drop policy if exists resource_updates_update_owner_or_admin on public.resource_updates;
create policy resource_updates_update_owner_or_admin on public.resource_updates for update to authenticated
  using (
    exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id = (select auth.uid()))
    or ((select public.is_admin()) and exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id is null and r.is_system))
  )
  with check (
    exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id = (select auth.uid()))
    or ((select public.is_admin()) and exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id is null and r.is_system))
  );
drop policy if exists resource_updates_delete_owner_or_admin on public.resource_updates;
create policy resource_updates_delete_owner_or_admin on public.resource_updates for delete to authenticated
  using (
    exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id = (select auth.uid()))
    or ((select public.is_admin()) and exists (select 1 from public.developer_resources r where r.id = resource_id and r.owner_id is null and r.is_system))
  );

drop policy if exists user_seen_resource_updates_select_own on public.user_seen_resource_updates;
create policy user_seen_resource_updates_select_own on public.user_seen_resource_updates for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists user_seen_resource_updates_insert_own on public.user_seen_resource_updates;
create policy user_seen_resource_updates_insert_own on public.user_seen_resource_updates for insert to authenticated
  with check (user_id = (select auth.uid()));
-- Seen history is append-only for clients; a row can be cleared only through a future explicit retention policy.

drop policy if exists memo_attachments_select_own on public.memo_attachments;
create policy memo_attachments_select_own on public.memo_attachments for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists memo_attachments_insert_own on public.memo_attachments;
create policy memo_attachments_insert_own on public.memo_attachments for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists memo_attachments_delete_own on public.memo_attachments;
create policy memo_attachments_delete_own on public.memo_attachments for delete to authenticated using (owner_id = (select auth.uid()));

-- Explicit grants keep browser roles limited to the operations protected above by RLS.
revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
revoke all on table public.profiles, public.user_preferences, public.admin_roles,
  public.categories, public.technologies, public.collections, public.memos,
  public.tags, public.memo_tags, public.favorites, public.memo_revisions,
  public.developer_resource_categories, public.developer_resources,
  public.developer_resource_category_links, public.user_resource_library,
  public.resource_updates, public.user_seen_resource_updates,
  public.memo_attachments from anon, authenticated;

grant select on public.categories, public.technologies, public.developer_resource_categories,
  public.developer_resources, public.developer_resource_category_links, public.resource_updates,
  public.memos to anon;
grant select on public.profiles, public.user_preferences, public.admin_roles,
  public.categories, public.technologies, public.collections, public.memos, public.tags,
  public.memo_tags, public.favorites, public.memo_revisions,
  public.developer_resource_categories, public.developer_resources,
  public.developer_resource_category_links, public.user_resource_library,
  public.resource_updates, public.user_seen_resource_updates,
  public.memo_attachments to authenticated;
grant update on public.profiles to authenticated;
grant insert, update on public.user_preferences to authenticated;
grant insert, update on public.categories, public.technologies, public.collections,
  public.memos, public.tags, public.developer_resource_categories,
  public.developer_resources to authenticated;
grant insert on public.user_resource_library to authenticated;
grant update (personal_notes, personal_rating, status, is_favorite, track_updates, last_tested_at, deleted_at)
  on public.user_resource_library to authenticated;
grant insert on public.user_seen_resource_updates to authenticated;
grant insert, delete on public.memo_tags, public.favorites,
  public.developer_resource_category_links, public.memo_attachments,
  public.tags, public.developer_resource_categories to authenticated;
grant insert, update, delete on public.resource_updates to authenticated;
grant select on public.user_unread_resource_updates to authenticated;

-- A private bucket is limited to safe raster/document types; remote SVGs are not accepted.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'memo-attachments', 'memo-attachments', false, 10485760,
  array['application/pdf', 'application/json', 'text/plain', 'text/markdown', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists memokit_attachment_objects_select_own on storage.objects;
create policy memokit_attachment_objects_select_own on storage.objects for select to authenticated
  using (bucket_id = 'memo-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists memokit_attachment_objects_insert_own on storage.objects;
create policy memokit_attachment_objects_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'memo-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists memokit_attachment_objects_update_own on storage.objects;
create policy memokit_attachment_objects_update_own on storage.objects for update to authenticated
  using (bucket_id = 'memo-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'memo-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists memokit_attachment_objects_delete_own on storage.objects;
create policy memokit_attachment_objects_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'memo-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Official starter categories only: no fictitious users, resources, versions or marketplace IDs.
insert into public.categories (owner_id, name, slug, description, icon_key, is_system, position)
values
  (null, 'Commandes', 'commandes', 'Commandes et outils en ligne de commande.', 'Terminal', true, 10),
  (null, 'Code', 'code', 'Extraits de code réutilisables.', 'Code2', true, 20),
  (null, 'Configurations', 'configurations', 'Configurations et fichiers de réglages.', 'Settings2', true, 30),
  (null, 'Procédures', 'procedures', 'Procédures et guides étape par étape.', 'ListChecks', true, 40),
  (null, 'Notes', 'notes', 'Notes techniques personnelles.', 'NotebookPen', true, 50),
  (null, 'SQL', 'sql', 'Requêtes SQL et notes de base de données.', 'Database', true, 60),
  (null, 'Raccourcis', 'raccourcis', 'Raccourcis clavier et astuces.', 'Keyboard', true, 70)
on conflict (owner_id, slug) do nothing;

-- Curated official references: verified public URLs; no logo files, release claims or installation state are implied.
insert into public.developer_resources (
  owner_id, resource_type, name, slug, publisher, description,
  website_url, documentation_url, repository_url, marketplace_url,
  package_name, external_identifier, icon_key, is_system, is_active
)
values
  (null, 'FRAMEWORK', 'Next.js', 'nextjs', 'Vercel', 'Framework React pour les applications web.',
    'https://nextjs.org/', 'https://nextjs.org/docs', 'https://github.com/vercel/next.js', null,
    'next', 'npm:next', 'PanelsTopLeft', true, true),
  (null, 'LIBRARY', 'React', 'react', 'Meta Open Source', 'Bibliothèque pour construire des interfaces utilisateur.',
    'https://react.dev/', 'https://react.dev/learn', 'https://github.com/react/react', null,
    'react', 'npm:react', 'Component', true, true),
  (null, 'SERVICE', 'Supabase', 'supabase', 'Supabase', 'Plateforme de développement avec PostgreSQL, Auth et Storage.',
    'https://supabase.com/', 'https://supabase.com/docs', 'https://github.com/supabase/supabase', null,
    null, 'supabase:platform', 'Database', true, true),
  (null, 'EXTENSION', 'Prettier - Code formatter', 'prettier-vscode', 'Prettier', 'Extension officielle Prettier pour Visual Studio Code.',
    'https://prettier.io/', 'https://prettier.io/docs/', 'https://github.com/prettier/prettier-vscode',
    'https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode',
    null, 'vscode:esbenp.prettier-vscode', 'Code2', true, true)
on conflict (owner_id, slug) do nothing;

insert into public.developer_resource_category_links (resource_id, category_id)
select r.id, c.id
  from (values
    ('nextjs', 'frontend'),
    ('react', 'frontend'),
    ('supabase', 'backend'),
    ('supabase', 'base-de-donnees'),
    ('prettier-vscode', 'productivite'),
    ('prettier-vscode', 'frontend')
  ) as selected_resources(resource_slug, category_slug)
  join public.developer_resources r on r.slug = selected_resources.resource_slug and r.owner_id is null
  join public.developer_resource_categories c on c.slug = selected_resources.category_slug and c.owner_id is null
on conflict (resource_id, category_id) do nothing;

insert into public.developer_resource_categories (owner_id, name, slug, description, icon_key, is_system, position)
values
  (null, 'Frontend', 'frontend', 'Bibliothèques, frameworks et outils frontend.', 'PanelsTopLeft', true, 10),
  (null, 'Backend', 'backend', 'Serveurs, runtimes et outils backend.', 'Server', true, 20),
  (null, 'CSS et UI', 'css-ui', 'Styles, composants et bibliothèques UI.', 'Paintbrush', true, 30),
  (null, 'State Management', 'state-management', 'Outils de gestion d’état.', 'Workflow', true, 40),
  (null, 'Animation', 'animation', 'Bibliothèques d’animation et d’interaction.', 'WandSparkles', true, 50),
  (null, 'Graphiques et visualisation', 'graphiques-visualisation', 'Graphiques et présentation de données.', 'ChartNoAxesCombined', true, 60),
  (null, 'Formulaires et validation', 'formulaires-validation', 'Formulaires et validation de données.', 'ListChecks', true, 70),
  (null, 'Tests', 'tests', 'Outils de tests et assurance qualité.', 'FlaskConical', true, 80),
  (null, 'API et intégrations', 'api-integrations', 'API, SDK et intégrations.', 'Cable', true, 90),
  (null, 'Base de données', 'base-de-donnees', 'Bases de données et outils associés.', 'Database', true, 100),
  (null, 'DevOps', 'devops', 'Déploiement, CI et opérations.', 'Container', true, 110),
  (null, 'IA', 'ia', 'Outils et plateformes d’intelligence artificielle.', 'BrainCircuit', true, 120),
  (null, 'Productivité', 'productivite', 'Outils de productivité pour développeurs.', 'Zap', true, 130),
  (null, 'Documentation', 'documentation', 'Outils et ressources de documentation.', 'BookOpen', true, 140),
  (null, 'Autres', 'autres', 'Autres ressources techniques.', 'Ellipsis', true, 150)
on conflict (owner_id, slug) do nothing;

-- Link curated resources after the official category rows exist.
insert into public.developer_resource_category_links (resource_id, category_id)
select r.id, c.id
  from (values
    ('nextjs', 'frontend'),
    ('react', 'frontend'),
    ('supabase', 'backend'),
    ('supabase', 'base-de-donnees'),
    ('prettier-vscode', 'productivite'),
    ('prettier-vscode', 'frontend')
  ) as selected_resources(resource_slug, category_slug)
  join public.developer_resources r on r.slug = selected_resources.resource_slug and r.owner_id is null
  join public.developer_resource_categories c on c.slug = selected_resources.category_slug and c.owner_id is null
on conflict (resource_id, category_id) do nothing;

# MemoKit database foundation

This document describes the SQL schema and access rules in `supabase/migrations`. Memo CRUD, Auth, and the Phase 14 client/API implementation are present. The Phase 14 SQL migration is additive but still requires manual application to the authorized MemoKit Cloud project before remote sync can run. Automated catalog crawling and community moderation remain out of scope.

## Schema and relationships

Supabase Auth's `auth.users.id` is the only identity source. A signup trigger creates one private `profiles` row and one `user_preferences` row. A before-delete trigger removes owner data in dependency order before Postgres cascades the Auth user, so `RESTRICT` references do not leave a partially deleted account.

| Table | Purpose |
| --- | --- |
| `profiles`, `user_preferences` | Private profile and per-user display preferences |
| `admin_roles` | Server-managed `SUPER_ADMIN`, `ADMIN`, and `MODERATOR` assignments |
| `categories`, `technologies`, `collections` | Global system or owner-scoped memo organization |
| `memos`, `tags`, `memo_tags`, `favorites` | Memos, owner-only tags and per-user favorites |
| `memo_revisions` | Immutable snapshots of the previous memo state |
| `sync_devices`, `memo_sync_operations` | Per-user devices and idempotent mutation records (Phase 14 migration pending Cloud application) |
| `memo_sync_changes`, `memo_sync_conflicts` | Ordered remote change feed and explicit revision conflicts (Phase 14 migration pending Cloud application) |
| `developer_resource_categories` | Global system or personal library categories |
| `developer_resources`, `developer_resource_category_links` | Official or personal technology, plugin and tool catalog |
| `user_resource_library` | Per-user status, notes, rating, favorite and update tracking |
| `resource_updates`, `user_seen_resource_updates` | Release/update records and per-user read history |
| `memo_attachments` | Private Storage object metadata tied to a memo and owner |
| `user_recent_memos` | Per-user last memo visit, unique by user and memo |

`user_unread_resource_updates` is a `security_invoker` view over a user's tracked resources and unseen updates. It respects RLS on its source tables.

System catalog rows use `owner_id IS NULL` and `is_system = true`; personal rows have a non-null `owner_id` and `is_system = false`. Composite unique keys and foreign keys bind memo/tag, memo/collection/technology, and resource-library owner relationships. Triggers prevent a personal technology from referencing another user's category, a collection from referencing another user's personal technology, and a memo from referencing a technology it cannot use.

## RLS and authorization

RLS is enabled on all application tables. Browser roles receive only the required table privileges; policies scope personal data by `auth.uid()`. The browser never supplies a trusted owner identity: insert/update policies compare it with the signed-in Supabase Auth subject, and cross-owner relationships have database constraints as a second check.

- Profiles and preferences are private to their owner.
- Official, active catalog categories and resources are readable without an account. Personal catalog rows are owner-only.
- A memo is private by default. Its owner can read it (including soft-deleted tombstones); other users and `anon` can read only `PUBLIC`, published, non-archived, non-deleted memos.
- `UNLISTED` is intentionally owner-only until a future server-side capability link exists. There is no public token or sharing route in this phase.
- Favorites, tags, revisions, resource tracking, seen-update history and attachment metadata are owner-only.
- `user_recent_memos` is scoped by `user_id`, has a composite memo-owner foreign key, and can be read/inserted/updated only by its authenticated owner.
- There is no hard-delete policy for memos or owner catalogs; the memo sync feed observes `deleted_at` tombstones rather than resurrecting deleted content.
- Clients cannot insert, update or delete `admin_roles`. `is_admin()` is a narrow `SECURITY DEFINER` predicate; it recognizes admins but not moderators. Official catalog changes are permitted only by the admin predicate or a trusted server/database operator.

The bootstrap script at `supabase/bootstrap/first_admin.sql` is deliberately outside migrations. It locks the role table, requires an existing `auth.users` UUID, fails if any admin role exists, and inserts exactly one `SUPER_ADMIN`. Replace the `NULL` value only when running it manually in the Supabase SQL Editor. Do not expose this operation through a browser endpoint.

## Memos, revisions and offline sync

`memos.client_id` is an optional per-owner idempotency key with a unique index. A before-update trigger compares business columns, stores the old title/description/content/type/language as the previous revision, and increments `revision`. No-op updates do not create a revision. IDs and owners cannot be changed on an existing memo.

The pending additive migration `20261218130000_phase14_memo_sync.sql` adds owner-scoped devices, idempotency records, a sequence-backed change feed and conflict records. The authenticated API derives ownership from `auth.uid()`; browser-supplied account IDs are checked against the session and SQL functions never accept a caller-selected owner. Security-definer functions fix `search_path`, check the authenticated identity and active device, and have explicit execute grants. RLS is enabled on all four tables; direct table privileges are revoked. Memo snapshots, tags and favorites are captured transactionally. A per-device cursor supports bounded pull pages and acknowledgement; memo revisions detect concurrent edits and logical deletions remain versioned tombstones.

The migration has **not** been applied to Supabase Cloud and its SQL functions have not been tested against PostgreSQL in this environment. Until the owner applies it manually to the authorized project, sync API calls return an unavailable/error state. Do not treat the checked-in migration as a remote schema change.

A GIN index on the generated `search_vector` supports a later global memo search. It is not an API or UI implementation.

## Developer resource library and watch history

`developer_resources` unifies libraries, frameworks, plugins, extensions, tools, services, APIs and AI tools. The unique external identifier index avoids duplicate catalog entries where a source identifier is supplied. `user_resource_library` allows one entry per resource/user and keeps personal status, notes, rating, favorites, test date and tracking preference. Personal resources can only be saved by their owner.

`resource_updates` holds a release/announcement and its source. A non-null `(resource_id, source, external_id)` is unique. No scraper or scheduled fetch is installed. Public catalog updates can only be written by an admin; updates on a personal resource can be managed by that resource's owner. A feed must distinguish those owner-entered records from verified official announcements. `user_seen_resource_updates` stores per-update read history; the unread view excludes precisely those seen rows.

The migration seeds official category rows and four curated catalog references: [Next.js](https://nextjs.org/), [React](https://react.dev/), [Supabase](https://supabase.com/docs) and the Prettier VS Code extension. These are real public product references, not sample user data or claims about installed software. No latest versions, release history, local installation state, logos or SVG assets are seeded. The extension marketplace identifier and listing were checked against the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode) and its [official extension repository](https://github.com/prettier/prettier-vscode). Catalog URLs are references only; clients must not inline external SVGs or treat an arbitrary `icon_url` as trusted. Prefer `icon_key`/Lucide, or a controlled local raster asset.

Phase 11 adds server-rendered catalog, personal-library, plugin/extension, detail and unread-update routes. Its additive migration adds an invoker `search_developer_resources` function for combined search, filters and PostgREST range pagination, plus invoker functions for transactional personal-resource creation, editing and soft deletion. The application derives user identity from Supabase Auth; RLS still governs every read and write. The migration adds verified starter references for ESLint, GitLens, Error Lens, Tailwind CSS IntelliSense, Zod, Vitest, Playwright Test and Vite. It does not seed versions or release announcements. For official resources, update links are rendered only when their HTTPS origin matches the resource's recorded website/docs or the path remains inside its recorded repository; personal links are not presented as verified official sources.

The starter references were checked against their [official project pages](https://eslint.org/), [Visual Studio Marketplace listings](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint), [GitHub repositories](https://github.com/gitkraken/vscode-gitlens), [Tailwind documentation](https://tailwindcss.com/docs), [Zod documentation](https://zod.dev/), [Vitest documentation](https://vitest.dev/guide/), [Playwright documentation](https://playwright.dev/docs/intro) and [Vite documentation](https://vite.dev/guide/). The GitLens documentation endpoint was not reliably reachable during verification and is therefore left unset.

The Phase 11 migration was confirmed in the authorized project's remote migration history. The interface does not claim that extensions are locally installed or that GitHub/npm synchronization is active.

## Attachments and sharing boundary

The migration creates the private `memo-attachments` Storage bucket with a 10 MiB limit and a MIME allowlist for PDF, JSON, text, Markdown, JPEG, PNG and WebP. Object policies require the first path segment to equal `auth.uid()`. Metadata has a composite memo-owner foreign key. There is no public attachment access and no automatic cleanup worker; a future upload/delete service must coordinate the object and metadata and validate actual file contents rather than trusting a supplied MIME type. External image URLs also need an application-side host allowlist before rendering.

Public memo visibility is the only sharing primitive in this schema. A later community phase still needs explicit profile disclosure, moderation/audit controls, capability links for unlisted content, abuse reporting and public attachment decisions.

## Supabase Cloud database and type generation

This project does not use Docker, WSL 2 or a local PostgreSQL installation. Use the Supabase CLI through `npx` and always verify the linked remote target.

For the MemoKit project, first authenticate and link the local checkout, then inspect the dry run before allowing a push:

```powershell
npx supabase login
npx supabase link --project-ref <PROJECT_REF>
npm run db:status
npm run db:push:dry-run
npm run db:lint:remote
npm run db:advisors
npm run db:push
npm run db:types:remote
```

`db:push` uses the CLI's interactive confirmation. It does not reset a database. The current CLI's `--remote` option targets the linked project; the CLI prints the resolved target. The Phase 14 implementation did not run `db push`, `db reset --remote`, or any other migration command on Cloud. Supabase CLI's migration and type-generation command behavior is documented in its [CLI reference](https://supabase.com/docs/reference/cli/introduction) and [type generation guide](https://supabase.com/docs/guides/api/rest/generating-types).

After registering an Auth user, run the first-admin bootstrap script manually only if an administrator is needed. OAuth provider credentials and redirects remain separate Supabase Auth configuration work.

## Phase 05 — MemoKit Supabase Cloud

The `memokit` project was linked explicitly to project reference `ufabmbnmsmxhmkqixplz`. The project sits in the `eu-west-1` region and was not reset locally or remotely.

The read-only remote migration history was confirmed through Phase 12, in order:

- `20261215090000_core_schema.sql`
- `20261215091000_resource_library.sql`
- `20261215092000_security_seed_storage.sql`
- `20261215093000_audit_hardening.sql`
- `20261215094000_is_admin_anon_revoke.sql`
- `20261216100000_phase08_organization_catalog.sql`
- `20261217100000_phase09_recent_search.sql`
- `20261218100000_phase10_profile_avatars.sql`
- `20261218110000_phase11_resource_library_app.sql`
- `20261218113000_phase11_1_resource_icons.sql`
- `20261218120000_phase12_data_restore.sql`

The Phase 14 migration `20261218130000_phase14_memo_sync.sql` is not present in the remote history; no Phase 14 migration was applied. No destructive reset or push to another project was used.

Remote `db lint --remote --fail-on error` reports no schema errors. Supabase Advisors reports no anonymous executable warning for `is_admin()` after the corrective migration. It retains an authenticated-user SECURITY DEFINER warning because authenticated RLS policies deliberately use the function; this is a configuration warning rather than a db lint error.

The [database.types.ts](../src/types/database.types.ts) file reflects the confirmed schema through Phase 12 and has local declarations for the pending Phase 14 RPCs. Regenerate it from Supabase only after applying the Phase 14 migration to the authorized project. Browser, server and proxy clients use `Database` for typed operations.

## Phase 08 — Memo organization catalog

The additive migration `20261216100000_phase08_organization_catalog.sql` extends the existing memo organization schema without dropping or rewriting existing rows. It adds an optional technology color, seeds official categories and technologies idempotently by global slug, and adds `soft_delete_memo_collection(uuid)`. The existing global/personal split remains `owner_id IS NULL` plus `is_system = true` for official rows and the authenticated user's ID plus `is_system = false` for personal rows. Existing RLS policies and the memo/collection/technology composite foreign key remain in force.

Official category rows can be read by all users. Official technologies remain read-only; `user_technologies` is the RLS-protected per-user selection of official entries available in their memo and collection forms. The migration backfills any existing memo-owner/official-technology associations so previously used official technologies stay selectable. New selection rows must point to an active global official technology. Personal categories and technologies are editable only by their owner. Collections remain owner-scoped. The collection removal function runs as the caller, checks the authenticated owner, clears only that owner's memo associations, then soft-deletes the collection in one database transaction. Memos and their contents are retained.

The Phase 08 migration was confirmed applied on the authorized MemoKit project (`ufabmbnmsmxhmkqixplz`, `eu-west-1`); the recorded verification also checked the new table's RLS and effective grants.

## Phase 09 — Memo search, tags and recent visits

The additive migration `20261217100000_phase09_recent_search.sql` creates the owner-scoped `user_recent_memos` table and indexes recent visits by user/time, memo creation dates, collections, and tag associations. The composite memo-owner foreign key prevents associating a visit with another user's memo. RLS permits authenticated users to select/insert/update only their own rows; anonymous access and general table privileges are revoked. `record_memo_view(uuid)` is an invoker function that checks the authenticated owner and ignores deleted memos; repeated visits within one minute do not update the row.

`search_user_memos` and `search_recent_memos` are invoker functions scoped to `auth.uid()`. They combine full-text memo search, tag and technology-name search, filters, stable sorting and server-side pagination without retrieving an entire user's reference ID sets. `list_user_tags` returns only the caller's tags with an aggregate memo count. Execution is granted only to `authenticated`; no service-role key or remote migration operation is used by the application code.

The Phase 09 migration was confirmed in the authorized project's remote migration history.

## Phase 10 — Personal settings and profile avatars

The settings feature reuses `user_preferences.theme`, `user_preferences.language`, and the existing per-user `preferences` JSON object; its RLS policies already restrict reads and writes to `auth.uid()`. The application validates every supported value before writing, applies updates immediately, and keeps a per-user local recovery copy when a network save fails. Supabase remains authoritative when its stored preferences can be loaded.

The additive migration `20261218100000_phase10_profile_avatars.sql` adds `profiles.avatar_path` and a private `memokit-profile-avatars` bucket limited to 2 MiB JPEG, PNG, and WebP files. Storage object policies bind every operation to the signed-in user's UUID path. The upload route independently checks the authenticated user, request origin, size, declared MIME type, and image signature; the browser never chooses the Storage path. The migration was confirmed in the authorized project's remote migration history.

The settings page reports owner-scoped counts only. There is no export endpoint, automatic purge, account deletion workflow, or other-session management UI; the page identifies those limitations rather than offering placeholder actions.

## Phase 11 — Technology resource library

The migration `20261218110000_phase11_resource_library_app.sql` was confirmed in the authorized project's remote migration history. Existing resource tables, RLS policies, grants, the unread-update view, and personal read history are reused. Its invoker RPCs add scalable server-side filtering/pagination and atomic personal-resource create/delete operations without exposing service credentials or allowing changes to official catalog rows.

The application pages are `/bibliotheque`, `/ma-bibliotheque`, `/plugins`, `/nouveautes`, and `/bibliotheque/[id]`. Official resources and personal resources remain separate; association removal and personal-resource removal use the existing `deleted_at` tombstones. Resource status, notes, ratings, test date, favorites and update tracking are scoped to the current user. The updates feed reads only `user_unread_resource_updates` and does not invent or fetch releases. Its source note explicitly states that no automatic ingestion is connected.

Phase 11.1 exposes personal-resource creation on the catalog and plugin pages, owner-only edit and soft delete on the detail page, and the existing per-user library controls for both official and personal resources. Personal-resource updates can be created, edited and deleted only by the owner; official catalog updates remain read-only to ordinary users. The seen-update history is append-only, so the feed supports read/unread filtering and marking an unread update as seen, but cannot mark a seen update unread. Its local additive migration `20261218113000_phase11_1_resource_icons.sql` was confirmed in the authorized project's remote migration history.

## Résultat de l’audit technique

L’audit a vérifié les trois migrations SQL initiales et la migration corrective ajoutée après l’audit. Docker Desktop n’était pas disponible dans le `PATH`, et Podman n’était pas disponible. `npm run db:start` a confirmé que Supabase CLI ne peut pas démarrer l’environnement local sans moteur de conteneurs. Les migrations n’ont donc pas été appliquées à une base locale et aucune base distante n’a été modifiée.

Corrections ajoutées:

- remplacement de l’icône Lucide `Github` inexistante par `GitBranch`;
- ajout de `20261215093000_audit_hardening.sql`;
- exigence de `track_updates = true` pour marquer une mise à jour comme vue;
- privilèges de lecture de `user_unread_resource_updates` limités à `authenticated`;
- ajout d’une politique DELETE pour les ressources personnelles.

Les tests PostgreSQL RLS complets restent à exécuter après installation de Docker Desktop ou Podman. Ne pas considérer les migrations comme validées sans sortie réelle de `db:reset` et `db:lint`.

```powershell
npm run db:start
npm run db:reset
npm run db:lint
npm run db:types
```

`db:reset` est réservé à une base locale jetable. Les commandes `db:push`, `db:push:dry-run` et `db:types:remote` ne doivent être utilisées qu’après lien explicite d’un projet et confirmation de la cible.

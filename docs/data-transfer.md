# MemoKit data transfer format

## Supported formats

MemoKit currently supports export format version `1`. This is independent of the MemoKit application version. Imports reject unknown format versions rather than interpreting them as version 1.

- **JSON** is a versioned data document and can be imported directly. Binary attachment contents are not embedded; the document lists their metadata and notes this limitation.
- **Markdown** export is a ZIP with `README.md`, `markdown/index.md`, and one Markdown file per memo. A leading `<!-- memokit:{...} -->` record preserves MemoKit metadata for re-import. Ordinary Markdown files are accepted with a title derived from the first heading or filename and default to private `NOTE` memos.
- **Complete backup** is a ZIP containing `manifest.json`, `README.md`, `data/backup.json`, Markdown files, and available attachment files under `attachments/`.

The JSON envelope has a `manifest` (`product`, `formatVersion`, `backupType`, `generatedAt`, item `counts`, `files`, and `limitations`) and a `data` object. `data` contains categories, technologies, collections, tags, memos, selected official technologies, personal resources, personal library entries, preferences, and attachment metadata. IDs and relation references are retained for reconnecting data; a restore maps them to the authenticated user's records and never trusts an owner ID from the file.

Official global resources are represented only as references in library entries. Personal resource content and library tracking data are exported. Historical memo revisions, profile/avatar data, resource update history, and binary files in JSON-only exports are not included.

## Validation and restore behavior

JSON is validated with strict Zod schemas, per-entity limits, supported enums, UUIDs, timestamps, and URL checks. Markdown metadata is accepted only when it matches the supported version. ZIP files are inspected without extracting to disk; path traversal, absolute paths, backslashes, symbolic links, duplicate paths, encryption, unsupported compression, corrupted entries, excessive entry counts, and excessive expansion are rejected.

Import analysis is read-only. It reports invalid entries and relation errors, exact matches (source ID or normalized title/type/content/technology/collection signature), and possible title/type conflicts. A title alone is not considered a duplicate. Relation errors block restoration. Unavailable official technologies require the user to select an accessible default technology. Existing memos are kept: exact matches are skipped, and no existing memo is updated. Preferences are replaced only after explicit confirmation; restoring public memos also requires explicit confirmation.

Database restoration runs in one transaction through the additive `restore_user_backup` invoker function. Attachment objects are uploaded into a unique path under the authenticated user's private storage prefix before the transaction; registration occurs in the transaction. Unregistered uploaded files are cleaned up after failure when it is safe to do so. If storage cleanup cannot be verified, the objects are retained rather than risking deletion of a referenced file.

## Technical limits

- One JSON or ZIP upload: at most 4 MiB; a request allows at most 20 files.
- Markdown: at most 20 files, each at most 1 MiB.
- ZIP: at most 100 entries, 24 MiB expanded total, 10 MiB per entry, and a 200:1 maximum expansion ratio.
- Import data: at most 2,000 memos/library entries, 1,000 categories/technologies/collections/resources/attachments, and 2,000 tags.
- Export queries are bounded to 2,000 rows per collection; selecting memos is limited to 100. ZIP exports include at most 3 MiB of attachment bytes and 100 total archive entries. JSON and generated archives are limited to 4 MiB.

Archives are built in memory in a single request, not streamed. An export that exceeds any limit fails rather than returning an incomplete backup. Large-account streaming or background exports are not currently supported.

## Migration status

The additive migration `20261218120000_phase12_data_restore.sql` defines the transactional restore function and is present in the confirmed remote migration history through Phase 12. The Phase 14 migration is separate and remains unapplied; see [Phase 14 synchronization](./phase14-sync.md).

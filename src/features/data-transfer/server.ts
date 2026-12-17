import { z } from "zod";

import {
  BackupSchema,
  MAX_TRANSFER_BYTES,
  safeMarkdownFilename,
  serializeMemoMarkdown,
  type BackupData,
} from "@/features/data-transfer/format";
import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type ExportFilters = {
  memoIds: string[];
  categoryId: string | null;
  technologyId: string | null;
  collectionId: string | null;
  memoType: string | null;
  favoritesOnly: boolean;
};

const EXPORT_ROW_LIMIT = 2000;
const PAGE_SIZE = 500;
const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
const memoTypeSchema = z.enum(["COMMAND", "CODE", "CONFIGURATION", "PROCEDURE", "NOTE", "SQL", "SHORTCUT"]);
const attachmentMimeSchema = z.enum([
  "application/pdf",
  "application/json",
  "text/plain",
  "text/markdown",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

async function readLimited<T>(
  label: string,
  readPage: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
    count: number | null;
  }>,
) {
  const rows: T[] = [];
  for (let from = 0; from <= EXPORT_ROW_LIMIT; from += PAGE_SIZE) {
    const { data, error, count } = await readPage(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`Impossible de lire ${label}.`);
    rows.push(...(data ?? []));
    if (rows.length > EXPORT_ROW_LIMIT || (count !== null && count > EXPORT_ROW_LIMIT)) {
      throw new Error(`L’export de ${label} dépasse la limite de ${EXPORT_ROW_LIMIT} éléments.`);
    }
    if (!data || data.length < PAGE_SIZE || rows.length >= (count ?? Number.MAX_SAFE_INTEGER)) break;
  }
  return rows;
}

function unique(values: Array<string | null | undefined>) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function nullableUrl(value: string | null) {
  if (!value) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function filtersAreEmpty(filters: ExportFilters) {
  return filters.memoIds.length === 0 &&
    !filters.categoryId &&
    !filters.technologyId &&
    !filters.collectionId &&
    !filters.memoType &&
    !filters.favoritesOnly;
}

function emptyData(): BackupData {
  return {
    categories: [],
    technologies: [],
    collections: [],
    tags: [],
    memos: [],
    selectedOfficialTechnologies: [],
    library: { personalResources: [], entries: [] },
    preferences: null,
    attachments: [],
  };
}

export async function buildBackup(
  supabase: SupabaseClient,
  ownerId: string,
  filters: ExportFilters,
  includeAttachmentBytes: boolean,
) {
  if (filters.memoType && !memoTypeSchema.safeParse(filters.memoType).success) {
    throw new Error("Le type de mémo sélectionné est invalide.");
  }
  const memoType = filters.memoType ? memoTypeSchema.parse(filters.memoType) : null;
  if (filters.memoIds.length > 100) throw new Error("Sélectionnez au maximum 100 mémos à la fois.");

  const fullExport = filtersAreEmpty(filters);
  let technologyIdsForCategory: string[] = [];
  if (filters.categoryId) {
    const { data: category, error } = await supabase
      .from("categories")
      .select("id, owner_id")
      .eq("id", filters.categoryId)
      .maybeSingle();
    if (error || !category || (category.owner_id !== null && category.owner_id !== ownerId)) {
      throw new Error("La catégorie sélectionnée n’est pas accessible.");
    }
    const technologyRows = await readLimited("les technologies de cette catégorie", (from, to) =>
      supabase
        .from("technologies")
        .select("id", { count: "exact" })
        .eq("category_id", category.id)
        .range(from, to));
    technologyIdsForCategory = technologyRows.map((row) => row.id);
  }

  const favorites = filters.favoritesOnly
    ? await readLimited("vos favoris", (from, to) =>
        supabase
          .from("favorites")
          .select("memo_id", { count: "exact" })
          .eq("owner_id", ownerId)
          .range(from, to))
    : [];
  const favoriteIds = unique(favorites.map((row) => row.memo_id));
  const selectedIds = [...new Set(filters.memoIds)];

  let memoQuery = supabase
    .from("memos")
    .select(
      "id, title, description, memo_type, content, code_language, technology_id, collection_id, visibility, revision, created_at, updated_at, deleted_at, archived_at, published_at",
      { count: "exact" },
    )
    .eq("owner_id", ownerId);
  if (selectedIds.length) memoQuery = memoQuery.in("id", selectedIds).is("deleted_at", null);
  if (filters.categoryId) {
    if (!technologyIdsForCategory.length) memoQuery = memoQuery.eq("id", "00000000-0000-0000-0000-000000000000");
    else memoQuery = memoQuery.in("technology_id", technologyIdsForCategory).is("deleted_at", null);
  }
  if (filters.technologyId) memoQuery = memoQuery.eq("technology_id", filters.technologyId).is("deleted_at", null);
  if (filters.collectionId) memoQuery = memoQuery.eq("collection_id", filters.collectionId).is("deleted_at", null);
  if (memoType) memoQuery = memoQuery.eq("memo_type", memoType).is("deleted_at", null);
  if (filters.favoritesOnly) {
    if (!favoriteIds.length) memoQuery = memoQuery.eq("id", "00000000-0000-0000-0000-000000000000");
    else memoQuery = memoQuery.in("id", favoriteIds).is("deleted_at", null);
  }
  const memoRows = await readLimited("vos mémos", (from, to) => memoQuery.range(from, to));
  if (selectedIds.length && memoRows.length !== selectedIds.length) {
    throw new Error("Un ou plusieurs mémos sélectionnés ne sont pas accessibles.");
  }
  if (!fullExport && memoRows.length === 0) {
    return createBackup(emptyData(), false, includeAttachmentBytes, []);
  }

  const memoIdList = memoRows.map((memo) => memo.id);
  const [personalCategoryRows, personalTechnologyRows, allCollections, allTags, selectionRows, preferencesResult] =
    await Promise.all([
      fullExport
        ? readLimited("vos catégories personnelles", (from, to) =>
            supabase
              .from("categories")
              .select("id, name, slug, description, icon_key, color, owner_id, is_active, position, created_at, updated_at, deleted_at", { count: "exact" })
              .eq("owner_id", ownerId)
              .range(from, to))
        : Promise.resolve([]),
      fullExport
        ? readLimited("vos technologies personnelles", (from, to) =>
            supabase
              .from("technologies")
              .select("id, category_id, name, slug, description, icon_key, color, website_url, documentation_url, owner_id, is_system, is_active, position, created_at, updated_at, deleted_at", { count: "exact" })
              .eq("owner_id", ownerId)
              .range(from, to))
        : Promise.resolve([]),
      fullExport
        ? readLimited("vos collections", (from, to) =>
            supabase
              .from("collections")
              .select("id, technology_id, name, slug, description, icon_key, position, created_at, updated_at, deleted_at", { count: "exact" })
              .eq("owner_id", ownerId)
              .range(from, to))
        : Promise.resolve([]),
      fullExport
        ? readLimited("vos tags", (from, to) =>
            supabase
              .from("tags")
              .select("id, name, slug, color, created_at, updated_at", { count: "exact" })
              .eq("owner_id", ownerId)
              .range(from, to))
        : Promise.resolve([]),
      fullExport
        ? readLimited("vos technologies officielles sélectionnées", (from, to) =>
            supabase
              .from("user_technologies")
              .select("technology_id", { count: "exact" })
              .eq("owner_id", ownerId)
              .range(from, to))
        : Promise.resolve([]),
      fullExport
        ? supabase
            .from("user_preferences")
            .select("theme, language, timezone, preferences")
            .eq("user_id", ownerId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
  if (preferencesResult.error) throw new Error("Impossible de lire vos préférences.");

  const referencedTechnologyIds = unique(memoRows.map((memo) => memo.technology_id));
  const allTechnologyIds = unique([
    ...referencedTechnologyIds,
    ...personalTechnologyRows.map((technology) => technology.id),
    ...selectionRows.map((selection) => selection.technology_id),
    ...allCollections.map((collection) => collection.technology_id),
  ]);
  const technologyRows = allTechnologyIds.length
    ? await readLimited("les technologies de vos données", (from, to) =>
        supabase
          .from("technologies")
          .select("id, category_id, name, slug, description, icon_key, color, website_url, documentation_url, owner_id, is_system, is_active, position, created_at, updated_at, deleted_at", { count: "exact" })
          .in("id", allTechnologyIds)
          .range(from, to))
    : [];
  const categoryIds = unique(technologyRows.map((technology) => technology.category_id));
  const categoryRows = categoryIds.length
    ? await readLimited("les catégories associées", (from, to) =>
        supabase
          .from("categories")
          .select("id, name, slug, description, icon_key, color, owner_id, is_system, is_active, position, created_at, updated_at, deleted_at", { count: "exact" })
          .in("id", categoryIds)
          .range(from, to))
    : [];
  const categoryMap = new Map(categoryRows.map((category) => [category.id, {
    id: category.id,
    name: category.name,
    slug: category.slug,
    isSystem: category.is_system,
  }]));
  const technologyMap = new Map(technologyRows.map((technology) => [technology.id, {
    id: technology.id,
    name: technology.name,
    slug: technology.slug,
    description: technology.description,
    iconKey: technology.icon_key,
    color: technology.color,
    websiteUrl: nullableUrl(technology.website_url),
    documentationUrl: nullableUrl(technology.documentation_url),
    isSystem: technology.is_system,
    isActive: technology.is_active,
    position: technology.position,
    createdAt: technology.created_at,
    updatedAt: technology.updated_at,
    deletedAt: technology.deleted_at,
    category: categoryMap.get(technology.category_id)!,
  }]));
  for (const memo of memoRows) {
    if (!technologyMap.has(memo.technology_id)) {
      throw new Error(`La technologie du mémo « ${memo.title} » n’est plus disponible.`);
    }
  }
  if (technologyRows.some((technology) => !categoryMap.has(technology.category_id))) {
    throw new Error("Une catégorie associée à vos technologies n’est plus disponible.");
  }

  const linkedRows = memoIdList.length
    ? await readLimited("les associations de tags", (from, to) =>
        supabase
          .from("memo_tags")
          .select("memo_id, tag_id", { count: "exact" })
          .eq("owner_id", ownerId)
          .in("memo_id", memoIdList)
          .range(from, to))
    : [];
  const linkedTagIds = unique(linkedRows.map((row) => row.tag_id));
  const tagIds = fullExport ? allTags.map((tag) => tag.id) : linkedTagIds;
  const tagRows = fullExport
    ? allTags
    : tagIds.length
      ? await readLimited("les tags associés", (from, to) =>
          supabase
            .from("tags")
            .select("id, name, slug, color, created_at, updated_at", { count: "exact" })
            .eq("owner_id", ownerId)
            .in("id", tagIds)
            .range(from, to))
      : [];
  const tagMap = new Map(tagRows.map((tag) => [tag.id, {
    id: tag.id,
    name: tag.name,
    slug: tag.slug,
    color: tag.color,
    createdAt: tag.created_at,
    updatedAt: tag.updated_at,
  }]));
  const tagsByMemo = new Map<string, NonNullable<BackupData["memos"][number]["tags"]>>();
  for (const link of linkedRows) {
    const tag = tagMap.get(link.tag_id);
    if (tag) tagsByMemo.set(link.memo_id, [...(tagsByMemo.get(link.memo_id) ?? []), tag]);
  }

  const referencedCollectionIds = unique(memoRows.map((memo) => memo.collection_id));
  const collectionRows = fullExport
    ? allCollections
    : referencedCollectionIds.length
      ? await readLimited("les collections associées", (from, to) =>
          supabase
            .from("collections")
            .select("id, technology_id, name, slug, description, icon_key, position, created_at, updated_at, deleted_at", { count: "exact" })
            .eq("owner_id", ownerId)
            .in("id", referencedCollectionIds)
            .range(from, to))
      : [];
  const collectionMap = new Map(collectionRows.map((collection) => [collection.id, {
    id: collection.id,
    technologyId: collection.technology_id,
    name: collection.name,
    slug: collection.slug,
    description: collection.description,
    iconKey: collection.icon_key,
    position: collection.position,
    createdAt: collection.created_at,
    updatedAt: collection.updated_at,
    deletedAt: collection.deleted_at,
  }]));
  const favoriteRows = memoIdList.length
    ? await readLimited("les favoris des mémos", (from, to) =>
        supabase
          .from("favorites")
          .select("memo_id", { count: "exact" })
          .eq("owner_id", ownerId)
          .in("memo_id", memoIdList)
          .range(from, to))
    : [];
  const favoriteSet = new Set(favoriteRows.map((row) => row.memo_id));
  const memos = memoRows.map((memo) => {
    const technology = technologyMap.get(memo.technology_id);
    const collection = memo.collection_id ? collectionMap.get(memo.collection_id) : null;
    if (!technology || (memo.collection_id && !collection)) {
      throw new Error(`Une association du mémo « ${memo.title} » est indisponible.`);
    }
    return {
      id: memo.id,
      title: memo.title,
      description: memo.description,
      memoType: memo.memo_type,
      content: memo.content,
      codeLanguage: memo.code_language,
      technologyId: memo.technology_id,
      collectionId: memo.collection_id,
      visibility: memo.visibility,
      revision: memo.revision,
      createdAt: memo.created_at,
      updatedAt: memo.updated_at,
      deletedAt: memo.deleted_at,
      archivedAt: memo.archived_at,
      publishedAt: memo.published_at,
      favorite: favoriteSet.has(memo.id),
      tags: tagsByMemo.get(memo.id) ?? [],
      technology,
      collection: memo.collection_id ? collection! : null,
    };
  });

  const personalResourceRows = fullExport
    ? await readLimited("vos ressources personnelles", (from, to) =>
        supabase
          .from("developer_resources")
          .select("id, resource_type, name, slug, publisher, description, website_url, documentation_url, repository_url, marketplace_url, package_name, external_identifier, icon_key, latest_version, latest_release_at, is_active, deleted_at, metadata, owner_id")
          .eq("owner_id", ownerId)
          .range(from, to))
    : [];
  const libraryRows = fullExport
    ? await readLimited("votre bibliothèque technologique", (from, to) =>
        supabase
          .from("user_resource_library")
          .select("resource_id, personal_notes, personal_rating, status, is_favorite, track_updates, last_seen_update_at, last_tested_at, added_at, deleted_at", { count: "exact" })
          .eq("user_id", ownerId)
          .range(from, to))
    : [];
  const resourceIds = unique([
    ...personalResourceRows.map((resource) => resource.id),
    ...libraryRows.map((entry) => entry.resource_id),
  ]);
  const resourceRows = resourceIds.length
    ? await readLimited("les ressources de votre bibliothèque", (from, to) =>
        supabase
          .from("developer_resources")
          .select("id, resource_type, name, slug, publisher, description, website_url, documentation_url, repository_url, marketplace_url, package_name, external_identifier, icon_key, latest_version, latest_release_at, is_active, deleted_at, metadata, owner_id")
          .in("id", resourceIds)
          .range(from, to))
    : [];
  const resourceLinks = resourceIds.length
    ? await readLimited("les catégories des ressources", (from, to) =>
        supabase
          .from("developer_resource_category_links")
          .select("resource_id, category_id", { count: "exact" })
          .in("resource_id", resourceIds)
          .range(from, to))
    : [];
  const resourceCategoryIds = unique(resourceLinks.map((link) => link.category_id));
  const resourceCategoryRows = resourceCategoryIds.length
    ? await readLimited("les catégories de ressources", (from, to) =>
        supabase
          .from("developer_resource_categories")
          .select("id, name, slug, owner_id")
          .in("id", resourceCategoryIds)
          .range(from, to))
    : [];
  const resourceCategoriesById = new Map(resourceCategoryRows.map((category) => [category.id, {
    id: category.id,
    name: category.name,
    slug: category.slug,
    isSystem: category.owner_id === null,
  }]));
  const resourceCategoryLinks = new Map<string, string[]>();
  for (const link of resourceLinks) {
    resourceCategoryLinks.set(link.resource_id, [
      ...(resourceCategoryLinks.get(link.resource_id) ?? []),
      link.category_id,
    ]);
  }
  const resourceMap = new Map(resourceRows.map((resource) => {
    const personal = resource.owner_id === ownerId;
    const metadata = resource.metadata && typeof resource.metadata === "object" && !Array.isArray(resource.metadata)
      ? resource.metadata
      : {};
    return [resource.id, {
      id: resource.id,
      ownerType: personal ? "personal" as const : "official" as const,
      resourceType: resource.resource_type,
      name: resource.name,
      slug: resource.slug,
      publisher: resource.publisher,
      description: personal ? resource.description : null,
      websiteUrl: personal ? nullableUrl(resource.website_url) : null,
      documentationUrl: personal ? nullableUrl(resource.documentation_url) : null,
      repositoryUrl: personal ? nullableUrl(resource.repository_url) : null,
      marketplaceUrl: personal ? nullableUrl(resource.marketplace_url) : null,
      packageName: resource.package_name,
      externalIdentifier: resource.external_identifier,
      iconKey: resource.icon_key,
      latestVersion: personal ? resource.latest_version : null,
      latestReleaseAt: personal ? resource.latest_release_at : null,
      isActive: resource.is_active,
      deletedAt: personal ? resource.deleted_at : null,
      metadata: personal ? metadata : {},
      categories: (resourceCategoryLinks.get(resource.id) ?? [])
        .map((id) => resourceCategoriesById.get(id))
        .filter((category): category is NonNullable<typeof category> => Boolean(category)),
    }];
  }));
  const personalResources = personalResourceRows
    .map((resource) => resourceMap.get(resource.id))
    .filter((resource): resource is NonNullable<typeof resource> => resource?.ownerType === "personal");
  const library = libraryRows.flatMap((entry) => {
    const resource = resourceMap.get(entry.resource_id);
    return resource ? [{
      resourceId: entry.resource_id,
      resource,
      personalNotes: entry.personal_notes,
      personalRating: entry.personal_rating,
      status: entry.status,
      isFavorite: entry.is_favorite,
      trackUpdates: entry.track_updates,
      lastSeenUpdateAt: entry.last_seen_update_at,
      lastTestedAt: entry.last_tested_at,
      addedAt: entry.added_at,
      deletedAt: entry.deleted_at,
    }] : [];
  });
  const missingLibraryReferences = libraryRows.length - library.length;
  if (includeAttachmentBytes && missingLibraryReferences > 0) {
    throw new Error("Une ou plusieurs ressources de bibliothèque ne sont plus disponibles. Aucun ZIP incomplet n’a été généré.");
  }

  const attachmentRows = fullExport
    ? await readLimited("les pièces jointes", (from, to) =>
        supabase
          .from("memo_attachments")
          .select("id, memo_id, storage_path, original_filename, mime_type, size_bytes", { count: "exact" })
          .eq("owner_id", ownerId)
          .range(from, to))
    : memoIdList.length
      ? await readLimited("les pièces jointes sélectionnées", (from, to) =>
          supabase
            .from("memo_attachments")
            .select("id, memo_id, storage_path, original_filename, mime_type, size_bytes", { count: "exact" })
            .eq("owner_id", ownerId)
            .in("memo_id", memoIdList)
            .range(from, to))
      : [];
  if (
    includeAttachmentBytes &&
    attachmentRows.reduce((total, attachment) => total + Number(attachment.size_bytes), 0) > MAX_ATTACHMENT_BYTES
  ) {
    throw new Error("Les pièces jointes dépassent 3 Mio au total. Aucun ZIP incomplet n’a été généré.");
  }

  const data: BackupData = {
    categories: (fullExport ? personalCategoryRows : categoryRows.filter((category) => category.owner_id === ownerId))
      .map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        description: category.description,
        iconKey: category.icon_key,
        color: category.color,
        isActive: category.is_active,
        position: category.position,
        createdAt: category.created_at,
        updatedAt: category.updated_at,
        deletedAt: category.deleted_at,
      })),
    technologies: technologyRows
      .filter((technology) =>
        technology.owner_id === ownerId ||
        (fullExport ? allTechnologyIds.includes(technology.id) : referencedTechnologyIds.includes(technology.id)),
      )
      .map((technology) => technologyMap.get(technology.id)!)
      .filter((technology) => Boolean(technology)),
    collections: collectionRows.map((collection) => ({
      id: collection.id,
      technologyId: collection.technology_id,
      name: collection.name,
      slug: collection.slug,
      description: collection.description,
      iconKey: collection.icon_key,
      position: collection.position,
      createdAt: collection.created_at,
      updatedAt: collection.updated_at,
      deletedAt: collection.deleted_at,
    })),
    tags: tagRows.map((tag) => tagMap.get(tag.id)!).filter(Boolean),
    memos,
    selectedOfficialTechnologies: technologyRows
      .filter((technology) => technology.owner_id === null && selectionRows.some((selection) => selection.technology_id === technology.id))
      .map((technology) => technologyMap.get(technology.id)!)
      .filter(Boolean),
    library: {
      personalResources,
      entries: library,
    },
    preferences: preferencesResult.data
      ? {
          theme: preferencesResult.data.theme,
          language: preferencesResult.data.language,
          timezone: preferencesResult.data.timezone,
          values: preferencesResult.data.preferences as Record<string, unknown>,
        }
      : null,
    attachments: attachmentRows.map((attachment) => ({
      id: attachment.id,
      memoId: attachment.memo_id,
      archivePath: includeAttachmentBytes
        ? `attachments/${attachment.id}-${safeMarkdownFilename(attachment.original_filename)}`
        : null,
      originalFilename: attachment.original_filename,
      mimeType: attachmentMimeSchema.parse(attachment.mime_type),
      sizeBytes: Number(attachment.size_bytes),
    })),
  };

  const attachmentFiles: Array<{ path: string; bytes: Uint8Array }> = [];
  if (includeAttachmentBytes) {
    for (const attachment of attachmentRows) {
      const { data: file, error } = await supabase.storage
        .from("memo-attachments")
        .download(attachment.storage_path);
      if (error || !file) {
        throw new Error(`La pièce jointe « ${attachment.original_filename} » est indisponible. Aucun ZIP n’a été généré.`);
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.byteLength !== Number(attachment.size_bytes)) {
        throw new Error(`La pièce jointe « ${attachment.original_filename} » est incomplète. Aucun ZIP n’a été généré.`);
      }
      attachmentFiles.push({
        path: `attachments/${attachment.id}-${safeMarkdownFilename(attachment.original_filename)}`,
        bytes,
      });
    }
  }

  return createBackup(
    data,
    fullExport,
    includeAttachmentBytes,
    attachmentFiles,
    missingLibraryReferences
      ? [`${missingLibraryReferences} référence(s) de bibliothèque indisponible(s) n’ont pas pu être exportées.`]
      : [],
  );
}

function createBackup(
  data: BackupData,
  fullExport: boolean,
  includesBinaries: boolean,
  attachmentFiles: Array<{ path: string; bytes: Uint8Array }>,
  extraLimitations: string[] = [],
) {
  const generatedAt = new Date().toISOString();
  const limitations = [
    ...(data.attachments.length && !includesBinaries
      ? ["Les fichiers binaires des pièces jointes ne sont pas inclus dans cet export JSON ou Markdown."]
      : []),
    ...extraLimitations,
  ];
  const document = BackupSchema.parse({
    manifest: {
      product: "MemoKit",
      formatVersion: 1,
      backupType: fullExport && includesBinaries ? "complete" : "memos",
      generatedAt,
      counts: {
        memos: data.memos.length,
        categories: data.categories.length,
        technologies: data.technologies.length,
        collections: data.collections.length,
        tags: data.tags.length,
        resources: new Set([
          ...data.library.personalResources.map((resource) => resource.id),
          ...data.library.entries.map((entry) => entry.resourceId),
        ]).size,
        attachments: data.attachments.length,
      },
      files: [],
      limitations,
    },
    data,
  });
  const json = JSON.stringify(document, null, 2);
  if (new TextEncoder().encode(json).byteLength > MAX_TRANSFER_BYTES) {
    throw new Error("Les données dépassent 4 Mio. Réduisez la sélection; aucun fichier incomplet n’a été généré.");
  }
  return { document, json, attachmentFiles, isFull: fullExport };
}

export function buildMarkdownIndex(memos: BackupData["memos"]) {
  const files = memos.map((memo) => ({
    memo,
    filename: `${memo.id}-${safeMarkdownFilename(memo.title)}.md`,
  }));
  const index = [
    "# Index des mémos MemoKit",
    "",
    ...files.map(({ memo, filename }) =>
      `- [${memo.title.replace(/[\[\]]/g, "\\$&")}](memos/${filename})`),
    "",
  ].join("\n");
  return {
    index,
    files: files.map(({ memo, filename }) => ({
      filename: `markdown/memos/${filename}`,
      content: serializeMemoMarkdown(memo),
    })),
  };
}

export function parseExportFilters(url: URL) {
  const ids = url.searchParams.getAll("memoId");
  const parsedIds = z.array(z.uuid()).max(100).safeParse(ids);
  if (!parsedIds.success) throw new Error("La sélection de mémos est invalide.");
  const categoryId = url.searchParams.get("categoryId");
  const technologyId = url.searchParams.get("technologyId");
  const collectionId = url.searchParams.get("collectionId");
  for (const id of [categoryId, technologyId, collectionId]) {
    if (id && !z.uuid().safeParse(id).success) throw new Error("Un filtre de données est invalide.");
  }
  const memoType = url.searchParams.get("memoType");
  if (memoType && !memoTypeSchema.safeParse(memoType).success) {
    throw new Error("Le type de mémo sélectionné est invalide.");
  }
  return {
    memoIds: parsedIds.data,
    categoryId,
    technologyId,
    collectionId,
    memoType,
    favoritesOnly: url.searchParams.get("favoritesOnly") === "true",
  };
}

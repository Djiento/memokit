import { z } from "zod";

const uuid = z.uuid();
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const nullableTimestamp = z.iso.datetime({ offset: true }).nullable();

export const MAX_TRANSFER_BYTES = 4 * 1024 * 1024;
export const MAX_UNCOMPRESSED_ZIP_BYTES = 24 * 1024 * 1024;
export const MAX_ARCHIVE_ENTRIES = 100;
export const FORMAT_VERSION = 1;

const CategorySchema = z.object({
  id: uuid,
  name: z.string().min(1).max(80),
  slug,
  description: z.string().max(500).nullable(),
  iconKey: z.string().max(64).nullable(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable(),
  isActive: z.boolean(),
  position: z.number().int(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  deletedAt: nullableTimestamp,
}).strict();

const CategoryReferenceSchema = z.object({
  id: uuid,
  name: z.string().min(1).max(80),
  slug,
  isSystem: z.boolean(),
}).strict();

const TechnologySchema = z.object({
  id: uuid,
  name: z.string().min(1).max(100),
  slug,
  description: z.string().max(1000).nullable(),
  iconKey: z.string().max(64).nullable(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable(),
  websiteUrl: z.string().url().nullable(),
  documentationUrl: z.string().url().nullable(),
  isSystem: z.boolean(),
  isActive: z.boolean(),
  position: z.number().int(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  deletedAt: nullableTimestamp,
  category: CategoryReferenceSchema,
}).strict();

const CollectionSchema = z.object({
  id: uuid,
  technologyId: uuid,
  name: z.string().min(1).max(100),
  slug,
  description: z.string().max(1000).nullable(),
  iconKey: z.string().max(64).nullable(),
  position: z.number().int(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  deletedAt: nullableTimestamp,
}).strict();

const TagSchema = z.object({
  id: uuid,
  name: z.string().min(1).max(50),
  slug,
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
}).strict();

const MemoSchema = z.object({
  id: uuid,
  title: z.string().min(1).max(200),
  description: z.string().max(2000).nullable(),
  memoType: z.enum(["COMMAND", "CODE", "CONFIGURATION", "PROCEDURE", "NOTE", "SQL", "SHORTCUT"]),
  content: z.string().max(500_000),
  codeLanguage: z.string().max(80).nullable(),
  technologyId: uuid,
  collectionId: uuid.nullable(),
  visibility: z.enum(["PRIVATE", "UNLISTED", "PUBLIC"]),
  revision: z.number().int().min(1),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  deletedAt: nullableTimestamp,
  archivedAt: nullableTimestamp,
  publishedAt: nullableTimestamp,
  favorite: z.boolean(),
  tags: z.array(TagSchema).max(100),
  technology: TechnologySchema,
  collection: CollectionSchema.nullable(),
}).strict();

const ResourceSchema = z.object({
  id: uuid,
  ownerType: z.enum(["personal", "official"]),
  resourceType: z.enum(["LIBRARY", "FRAMEWORK", "PLUGIN", "EXTENSION", "TOOL", "SERVICE", "API", "AI_TOOL", "OTHER"]),
  name: z.string().min(1).max(160),
  slug,
  publisher: z.string().max(160).nullable(),
  description: z.string().max(4000).nullable(),
  websiteUrl: z.string().url().nullable(),
  documentationUrl: z.string().url().nullable(),
  repositoryUrl: z.string().url().nullable(),
  marketplaceUrl: z.string().url().nullable(),
  packageName: z.string().max(255).nullable(),
  externalIdentifier: z.string().max(255).nullable(),
  iconKey: z.string().max(64).nullable(),
  latestVersion: z.string().max(100).nullable(),
  latestReleaseAt: nullableTimestamp,
  isActive: z.boolean(),
  deletedAt: nullableTimestamp,
  metadata: z.record(z.string(), z.unknown()),
  categories: z.array(CategoryReferenceSchema).max(100),
}).strict();

const LibraryEntrySchema = z.object({
  resourceId: uuid,
  resource: ResourceSchema,
  personalNotes: z.string().max(10_000).nullable(),
  personalRating: z.number().int().min(1).max(5).nullable(),
  status: z.enum(["WANT_TO_TRY", "TESTING", "TESTED", "USING", "ARCHIVED", "DISMISSED"]),
  isFavorite: z.boolean(),
  trackUpdates: z.boolean(),
  lastSeenUpdateAt: nullableTimestamp,
  lastTestedAt: nullableTimestamp,
  addedAt: z.iso.datetime({ offset: true }),
  deletedAt: nullableTimestamp,
}).strict();

const AttachmentSchema = z.object({
  id: uuid,
  memoId: uuid,
  archivePath: z.string().max(512).nullable(),
  originalFilename: z.string().min(1).max(255),
  mimeType: z.enum(["application/pdf", "application/json", "text/plain", "text/markdown", "image/jpeg", "image/png", "image/webp"]),
  sizeBytes: z.number().int().min(1).max(10 * 1024 * 1024),
}).strict();

const PreferencesSchema = z.object({
  theme: z.enum(["SYSTEM", "LIGHT", "DARK"]),
  language: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/),
  timezone: z.string().min(1).max(100),
  values: z.record(z.string(), z.unknown()),
}).strict();

export const BackupManifestSchema = z.object({
  product: z.literal("MemoKit"),
  formatVersion: z.literal(FORMAT_VERSION),
  backupType: z.enum(["memos", "complete"]),
  generatedAt: z.iso.datetime({ offset: true }),
  counts: z.object({
    memos: z.number().int().nonnegative(),
    categories: z.number().int().nonnegative(),
    technologies: z.number().int().nonnegative(),
    collections: z.number().int().nonnegative(),
    tags: z.number().int().nonnegative(),
    resources: z.number().int().nonnegative(),
    attachments: z.number().int().nonnegative(),
  }).strict(),
  files: z.array(z.string().max(512)).max(MAX_ARCHIVE_ENTRIES),
  limitations: z.array(z.string().max(500)).max(20),
}).strict();

export const BackupDataSchema = z.object({
  categories: z.array(CategorySchema).max(1000),
  technologies: z.array(TechnologySchema).max(1000),
  collections: z.array(CollectionSchema).max(1000),
  tags: z.array(TagSchema).max(2000),
  memos: z.array(MemoSchema).max(2000),
  selectedOfficialTechnologies: z.array(TechnologySchema).max(1000),
  library: z.object({
    personalResources: z.array(ResourceSchema).max(1000),
    entries: z.array(LibraryEntrySchema).max(2000),
  }).strict(),
  preferences: PreferencesSchema.nullable(),
  attachments: z.array(AttachmentSchema).max(1000),
}).strict();

export const BackupSchema = z.object({
  manifest: BackupManifestSchema,
  data: BackupDataSchema,
}).strict();

export type BackupData = z.infer<typeof BackupDataSchema>;
export type BackupDocument = z.infer<typeof BackupSchema>;
export type BackupManifest = z.infer<typeof BackupManifestSchema>;

const MAX_ERRORS = 50;

export type ImportIssue = {
  item: string;
  index?: number;
  field: string;
  message: string;
};

const arrayFields = [
  "categories",
  "technologies",
  "collections",
  "tags",
  "memos",
  "selectedOfficialTechnologies",
  "attachments",
] as const;

export function parseBackupDocument(input: unknown) {
  const envelope = z.object({
    manifest: BackupManifestSchema,
    data: z.object({
      categories: z.array(z.unknown()).max(1000),
      technologies: z.array(z.unknown()).max(1000),
      collections: z.array(z.unknown()).max(1000),
      tags: z.array(z.unknown()).max(2000),
      memos: z.array(z.unknown()).max(2000),
      selectedOfficialTechnologies: z.array(z.unknown()).max(1000),
      library: z.object({
        personalResources: z.array(z.unknown()).max(1000),
        entries: z.array(z.unknown()).max(2000),
      }).strict(),
      preferences: z.unknown().nullable(),
      attachments: z.array(z.unknown()).max(1000),
    }).strict(),
  }).strict().safeParse(input);

  if (!envelope.success) {
    return {
      document: null,
      issues: envelope.error.issues.slice(0, MAX_ERRORS).map((issue) => ({
        item: "fichier",
        field: issue.path.join(".") || "structure",
        message: issue.message,
      })),
      invalidCount: envelope.error.issues.length,
    };
  }

  const issues: ImportIssue[] = [];
  let invalidCount = 0;
  const validated: Record<string, unknown> = {};
  const schemaByField = {
    categories: CategorySchema,
    technologies: TechnologySchema,
    collections: CollectionSchema,
    tags: TagSchema,
    memos: MemoSchema,
    selectedOfficialTechnologies: TechnologySchema,
    attachments: AttachmentSchema,
  } as const;

  for (const field of arrayFields) {
    const accepted: unknown[] = [];
    envelope.data.data[field].forEach((value, index) => {
      const result = schemaByField[field].safeParse(value);
      if (result.success) {
        accepted.push(result.data);
      } else {
        invalidCount += 1;
        result.error.issues.forEach((issue) => {
          if (issues.length < MAX_ERRORS) {
            issues.push({
              item: field,
              index,
              field: issue.path.join(".") || "élément",
              message: issue.message,
            });
          }
        });
      }
    });
    validated[field] = accepted;
  }

  const personalResources: unknown[] = [];
  envelope.data.data.library.personalResources.forEach((value, index) => {
    const result = ResourceSchema.safeParse(value);
    if (result.success) personalResources.push(result.data);
    else {
      invalidCount += 1;
      if (issues.length < MAX_ERRORS) {
        issues.push({
          item: "ressources personnelles",
          index,
          field: result.error.issues[0]?.path.join(".") || "élément",
          message: result.error.issues[0]?.message ?? "Élément invalide.",
        });
      }
    }
  });

  const entries: unknown[] = [];
  envelope.data.data.library.entries.forEach((value, index) => {
    const result = LibraryEntrySchema.safeParse(value);
    if (result.success) entries.push(result.data);
    else {
      invalidCount += 1;
      if (issues.length < MAX_ERRORS) {
        issues.push({
          item: "bibliothèque",
          index,
          field: result.error.issues[0]?.path.join(".") || "élément",
          message: result.error.issues[0]?.message ?? "Élément invalide.",
        });
      }
    }
  });

  const preferences = envelope.data.data.preferences === null
    ? null
    : PreferencesSchema.safeParse(envelope.data.data.preferences);
  if (preferences && !preferences.success) {
    invalidCount += 1;
    if (issues.length < MAX_ERRORS) {
      issues.push({
        item: "préférences",
        field: preferences.error.issues[0]?.path.join(".") || "élément",
        message: preferences.error.issues[0]?.message ?? "Préférences invalides.",
      });
    }
  }

  const document = BackupSchema.safeParse({
    manifest: envelope.data.manifest,
    data: {
      ...validated,
      library: {
        personalResources,
        entries,
      },
      preferences: preferences === null ? null : preferences.success ? preferences.data : null,
    },
  });

  return {
    document: document.success ? document.data : null,
    issues,
    invalidCount,
  };
}

export function safeMarkdownFilename(value: string) {
  const normalized = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return normalized || "memo";
}

export function serializeMemoMarkdown(memo: BackupData["memos"][number]) {
  const metadata = {
    formatVersion: FORMAT_VERSION,
    id: memo.id,
    description: memo.description,
    memoType: memo.memoType,
    codeLanguage: memo.codeLanguage,
    technology: {
      id: memo.technology.id,
      slug: memo.technology.slug,
      name: memo.technology.name,
    },
    category: memo.technology.category,
    collection: memo.collection
      ? { id: memo.collection.id, slug: memo.collection.slug, name: memo.collection.name }
      : null,
    tags: memo.tags.map((tag) => ({ id: tag.id, name: tag.name, slug: tag.slug, color: tag.color })),
    visibility: memo.visibility,
    favorite: memo.favorite,
    revision: memo.revision,
    createdAt: memo.createdAt,
    updatedAt: memo.updatedAt,
  };
  const language = memo.codeLanguage ? ` ${memo.codeLanguage.replace(/[^A-Za-z0-9_+-]/g, "")}` : "";
  const body = memo.memoType === "CODE" || memo.memoType === "COMMAND" || memo.memoType === "SQL"
    ? `\n\`\`\`${language.trim()}\n${memo.content}\n\`\`\``
    : `\n${memo.content}`;

  return `<!-- memokit:${JSON.stringify(metadata)} -->\n# ${memo.title}\n${memo.description ? `\n> ${memo.description}\n` : ""}${body}\n`;
}

const memoMarkdownMetadataSchema = z.object({
  formatVersion: z.literal(FORMAT_VERSION),
  id: uuid.optional(),
  description: z.string().max(2000).nullable().optional(),
  memoType: z.enum(["COMMAND", "CODE", "CONFIGURATION", "PROCEDURE", "NOTE", "SQL", "SHORTCUT"]).optional(),
  codeLanguage: z.string().max(80).nullable().optional(),
  technology: z.object({ id: uuid.optional(), slug, name: z.string().max(100) }).strict().optional(),
  category: CategoryReferenceSchema.optional(),
  collection: z.object({ id: uuid.optional(), slug, name: z.string().max(100) }).strict().nullable().optional(),
  tags: z.array(z.object({ id: uuid.optional(), name: z.string().min(1).max(50), slug, color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable() }).strict()).max(100).optional(),
  visibility: z.enum(["PRIVATE", "UNLISTED", "PUBLIC"]).optional(),
  favorite: z.boolean().optional(),
  revision: z.number().int().min(1).optional(),
  createdAt: z.iso.datetime({ offset: true }).optional(),
  updatedAt: z.iso.datetime({ offset: true }).optional(),
}).strict();

export function parseMarkdownMemo(filename: string, text: string, technologyId: string | null) {
  const metadataMatch = text.match(/^<!-- memokit:(\{[^\r\n]*\}) -->\r?\n?/);
  let metadata: z.infer<typeof memoMarkdownMetadataSchema> = { formatVersion: FORMAT_VERSION };
  let content = text;
  if (metadataMatch) {
    let raw: unknown;
    try {
      raw = JSON.parse(metadataMatch[1]);
    } catch {
      return { memo: null, issue: "Les métadonnées MemoKit ne sont pas un JSON valide." };
    }
    const parsedMetadata = memoMarkdownMetadataSchema.safeParse(raw);
    if (!parsedMetadata.success) {
      return { memo: null, issue: "Les métadonnées MemoKit ne respectent pas le format pris en charge." };
    }
    metadata = parsedMetadata.data;
    content = text.slice(metadataMatch[0].length);
  }

  const heading = content.match(/^#\s+(.+)\s*$/m);
  const title = heading?.[1]?.trim() || filename.replace(/\.md$/i, "").replace(/[-_]+/g, " ").trim();
  if (!title) return { memo: null, issue: "Le titre est absent." };
  const body = heading
    ? content.slice(heading.index! + heading[0].length).replace(/^\s*\n/, "")
    : content;
  const description = metadata.description ?? null;
  const codeBlock = body.match(/^\s*```([^\r\n]*)\r?\n([\s\S]*?)\r?\n```\s*$/);

  return {
    memo: {
      sourceId: metadata.id ?? null,
      title: title.slice(0, 200),
      description,
      memoType: metadata.memoType ?? (codeBlock ? "CODE" : "NOTE"),
      content: codeBlock?.[2] ?? body,
      codeLanguage: metadata.codeLanguage ?? codeBlock?.[1]?.trim() ?? null,
      technologyId,
      technologySlug: metadata.technology?.slug ?? null,
      categorySlug: metadata.category?.slug ?? null,
      collectionSlug: metadata.collection?.slug ?? null,
      tags: metadata.tags?.map(({ name, slug, color }) => ({ name, slug, color })) ?? [],
      visibility: metadata.visibility ?? "PRIVATE",
      favorite: metadata.favorite ?? false,
      revision: metadata.revision ?? 1,
      createdAt: metadata.createdAt ?? null,
      updatedAt: metadata.updatedAt ?? null,
    },
    issue: null,
  };
}

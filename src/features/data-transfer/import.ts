import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  BackupSchema,
  MAX_TRANSFER_BYTES,
  parseBackupDocument,
  parseMarkdownMemo,
  type BackupData,
  type BackupDocument,
  type ImportIssue,
} from "@/features/data-transfer/format";
import { readSafeZipEntries } from "@/features/data-transfer/zip";
import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type ImportFile = {
  name: string;
  type: string;
  size: number;
  bytes: Uint8Array;
};

const MAX_FILES = 20;
const MAX_MARKDOWN_BYTES = 1024 * 1024;
const memoTypeSchema = z.enum(["COMMAND", "CODE", "CONFIGURATION", "PROCEDURE", "NOTE", "SQL", "SHORTCUT"]);

function emptyBackupData(): BackupData {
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

export type ParsedImport = {
  document: BackupDocument | null;
  issues: ImportIssue[];
  invalidCount: number;
  hasBlockingRelations: boolean;
  attachments: Array<{
    sourceId: string;
    archivePath: string;
    memoId: string;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    bytes: Uint8Array;
  }>;
  limitations: string[];
};

function issue(item: string, field: string, message: string, index?: number): ImportIssue {
  return { item, field, message, ...(index === undefined ? {} : { index }) };
}

function matchesExtension(name: string, extension: string) {
  return name.toLowerCase().endsWith(extension);
}

function isMarkdownName(name: string) {
  return matchesExtension(name, ".md") || matchesExtension(name, ".markdown");
}
function decodeUtf8(bytes: Uint8Array) {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function validateAttachment(type: string, bytes: Uint8Array) {
  if (bytes.length === 0 || bytes.length > 10 * 1024 * 1024) return "La pièce jointe dépasse la taille autorisée.";
  if (type === "application/pdf") {
    return decodeAscii(bytes.subarray(0, 5)) === "%PDF-" ? null : "Le contenu ne correspond pas à un PDF.";
  }
  if (type === "application/json") {
    try {
      JSON.parse(decodeUtf8(bytes));
      return null;
    } catch {
      return "Le contenu JSON de la pièce jointe est invalide.";
    }
  }
  if (type === "text/plain" || type === "text/markdown") {
    try {
      decodeUtf8(bytes);
      return null;
    } catch {
      return "Le contenu texte de la pièce jointe n’est pas un texte UTF-8 valide.";
    }
  }
  if (type === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      ? null
      : "Le contenu ne correspond pas à une image JPEG.";
  }
  if (type === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
      ? null
      : "Le contenu ne correspond pas à une image PNG.";
  }
  if (type === "image/webp") {
    return bytes.length >= 12 &&
      decodeAscii(bytes.subarray(0, 4)) === "RIFF" &&
      decodeAscii(bytes.subarray(8, 12)) === "WEBP"
      ? null
      : "Le contenu ne correspond pas à une image WebP.";
  }
  return "Le type de pièce jointe n’est pas autorisé.";
}

function decodeAscii(bytes: Uint8Array) {
  return String.fromCharCode(...bytes);
}

function toUniqueIssues(issues: ImportIssue[]) {
  const seen = new Set<string>();
  return issues.filter((item) => {
    const key = `${item.item}:${item.index ?? ""}:${item.field}:${item.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 50);
}

function validateRelations(document: BackupDocument, issues: ImportIssue[]) {
  const initialIssueCount = issues.length;
  const memoIds = new Set<string>();
  const categoryIds = new Set(document.data.categories.map((category) => category.id));
  const technologyIds = new Set([
    ...document.data.technologies.map((technology) => technology.id),
    ...document.data.selectedOfficialTechnologies.map((technology) => technology.id),
  ]);
  const collectionIds = new Set(document.data.collections.map((collection) => collection.id));
  const seenEntityIds = new Set<string>();
  const checkUniqueIds = (kind: string, ids: string[]) => {
    for (const id of ids) {
      if (seenEntityIds.has(`${kind}:${id}`)) {
        issues.push(issue(kind, "id", "Identifiant répété."));
      }
      seenEntityIds.add(`${kind}:${id}`);
    }
  };
  checkUniqueIds("catégories", document.data.categories.map((category) => category.id));
  checkUniqueIds("technologies", document.data.technologies.map((technology) => technology.id));
  checkUniqueIds("collections", document.data.collections.map((collection) => collection.id));
  checkUniqueIds("tags", document.data.tags.map((tag) => tag.id));

  for (const [index, technology] of document.data.technologies.entries()) {
    if (!technology.isSystem && !categoryIds.has(technology.category.id) && !technology.category.isSystem) {
      issues.push(issue("technologies", "category", "La catégorie personnelle associée est absente.", index));
    }
  }
  for (const [index, collection] of document.data.collections.entries()) {
    if (!technologyIds.has(collection.technologyId)) {
      issues.push(issue("collections", "technologyId", "La technologie associée est absente.", index));
    }
  }
  for (const [index, memo] of document.data.memos.entries()) {
    if (memoIds.has(memo.id)) {
      issues.push(issue("memos", "id", "Identifiant de mémo répété.", index));
    }
    memoIds.add(memo.id);
    if (memo.technology.id !== memo.technologyId) {
      issues.push(issue("memos", "technologyId", "La référence de technologie ne correspond pas.", index));
    }
    if (!technologyIds.has(memo.technologyId)) {
      issues.push(issue("memos", "technologyId", "La technologie n’est pas déclarée dans la sauvegarde.", index));
    }
    if (memo.collectionId && !collectionIds.has(memo.collectionId)) {
      issues.push(issue("memos", "collectionId", "La collection n’est pas déclarée dans la sauvegarde.", index));
    }
    if (memo.collection && (
      memo.collection.id !== memo.collectionId ||
      memo.collection.technologyId !== memo.technologyId
    )) {
      issues.push(issue("memos", "collectionId", "La collection ne correspond pas à la technologie.", index));
    }
  }
  for (const [index, attachment] of document.data.attachments.entries()) {
    if (!memoIds.has(attachment.memoId)) {
      issues.push(issue("attachments", "memoId", "La pièce jointe ne référence aucun mémo importable.", index));
    }
  }
  return issues.slice(initialIssueCount).some((item) => item.item !== "attachments");
}

export async function getSelectableTechnology(
  supabase: SupabaseClient,
  ownerId: string,
  technologyId: string | null,
) {
  if (!technologyId || !z.uuid().safeParse(technologyId).success) return null;
  const { data: technology, error } = await supabase
    .from("technologies")
    .select("id, category_id, name, slug, description, icon_key, color, website_url, documentation_url, owner_id, is_system, is_active, position, created_at, updated_at, deleted_at")
    .eq("id", technologyId)
    .maybeSingle();
  if (
    error ||
    !technology ||
    !technology.is_active ||
    technology.deleted_at ||
    (technology.owner_id !== ownerId && !technology.is_system)
  ) {
    return null;
  }
  if (technology.is_system) {
    const { data: selected, error: selectedError } = await supabase
      .from("user_technologies")
      .select("technology_id")
      .eq("owner_id", ownerId)
      .eq("technology_id", technology.id)
      .maybeSingle();
    if (selectedError || !selected) return null;
  }
  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id, name, slug, is_system")
    .eq("id", technology.category_id)
    .maybeSingle();
  if (categoryError || !category) return null;
  return {
    id: technology.id,
    name: technology.name,
    slug: technology.slug,
    description: technology.description,
    iconKey: technology.icon_key,
    color: technology.color,
    websiteUrl: technology.website_url,
    documentationUrl: technology.documentation_url,
    isSystem: technology.is_system,
    isActive: technology.is_active,
    position: technology.position,
    createdAt: technology.created_at,
    updatedAt: technology.updated_at,
    deletedAt: technology.deleted_at,
    category: {
      id: category.id,
      name: category.name,
      slug: category.slug,
      isSystem: category.is_system,
    },
  };
}

export async function getMissingRequiredOfficialTechnologySlugs(
  supabase: SupabaseClient,
  document: BackupDocument | null,
) {
  if (!document) return [];
  const requiredTechnologyIds = new Set([
    ...document.data.memos.map((memo) => memo.technologyId),
    ...document.data.collections.map((collection) => collection.technologyId),
  ]);
  const missingSlugs = new Set<string>();
  for (const technology of document.data.technologies) {
    if (!technology.isSystem || !requiredTechnologyIds.has(technology.id)) continue;
    const { data: current, error } = await supabase
      .from("technologies")
      .select("id")
      .is("owner_id", null)
      .eq("is_system", true)
      .eq("is_active", true)
      .is("deleted_at", null)
      .eq("slug", technology.slug)
      .maybeSingle();
    if (error) throw new Error("Impossible de vérifier les technologies officielles de la sauvegarde.");
    if (!current) missingSlugs.add(technology.slug);
  }
  return [...missingSlugs];
}

async function markdownDocument(
  supabase: SupabaseClient,
  ownerId: string,
  markdownFiles: Array<{ name: string; bytes: Uint8Array }>,
  defaultTechnologyId: string | null,
) {
  const now = new Date().toISOString();
  const issues: ImportIssue[] = [];
  const memos: BackupData["memos"] = [];
  const technologyCache = new Map<string, NonNullable<Awaited<ReturnType<typeof getSelectableTechnology>>>>();

  for (const [index, file] of markdownFiles.entries()) {
    let text: string;
    try {
      text = decodeUtf8(file.bytes);
    } catch {
      issues.push(issue("Markdown", "contenu", "Le fichier n’est pas un texte UTF-8 valide.", index));
      continue;
    }
    const metadataMatch = text.match(/^<!-- memokit:(\{[^\r\n]*\}) -->/);
    let metadataTechnologyId: string | null = null;
    if (metadataMatch) {
      try {
        const metadata: unknown = JSON.parse(metadataMatch[1]);
        if (typeof metadata === "object" && metadata !== null && "technology" in metadata) {
          const technology = metadata.technology;
          if (typeof technology === "object" && technology !== null && "id" in technology &&
              typeof technology.id === "string" && z.uuid().safeParse(technology.id).success) {
            metadataTechnologyId = technology.id;
          }
        }
      } catch {
        issues.push(issue("Markdown", "métadonnées", "Les métadonnées MemoKit ne sont pas un JSON valide.", index));
        continue;
      }
    }
    let technology = metadataTechnologyId ? technologyCache.get(metadataTechnologyId) : undefined;
    if (!technology && metadataTechnologyId) {
      technology = await getSelectableTechnology(supabase, ownerId, metadataTechnologyId) ?? undefined;
      if (technology) technologyCache.set(metadataTechnologyId, technology);
    }
    if (!technology && defaultTechnologyId) {
      technology = technologyCache.get(defaultTechnologyId);
      if (!technology) {
        technology = await getSelectableTechnology(supabase, ownerId, defaultTechnologyId) ?? undefined;
        if (technology) technologyCache.set(defaultTechnologyId, technology);
      }
    }
    if (!technology) {
      issues.push(issue("Markdown", "technologie", "Choisissez une technologie disponible avant de prévisualiser ce fichier.", index));
      continue;
    }

    const parsed = parseMarkdownMemo(file.name, text, technology.id);
    const memoType = parsed.memo ? memoTypeSchema.safeParse(parsed.memo.memoType) : null;
    if (!parsed.memo || !memoType?.success) {
      issues.push(issue("Markdown", "contenu", parsed.issue ?? "Le type de mémo est invalide.", index));
      continue;
    }
    const memo = parsed.memo;
    const tags = memo.tags.map((tag) => ({
      id: randomUUID(),
      name: tag.name,
      slug: tag.slug,
      color: tag.color,
      createdAt: now,
      updatedAt: now,
    }));
    memos.push({
      id: memo.sourceId ?? randomUUID(),
      title: memo.title,
      description: memo.description,
      memoType: memoType.data,
      content: memo.content,
      codeLanguage: memo.codeLanguage,
      technologyId: technology.id,
      collectionId: null,
      visibility: memo.visibility,
      revision: memo.revision,
      createdAt: memo.createdAt ?? now,
      updatedAt: memo.updatedAt ?? now,
      deletedAt: null,
      archivedAt: null,
      publishedAt: memo.visibility === "PUBLIC" ? now : null,
      favorite: memo.favorite,
      tags,
      technology,
      collection: null,
    });
  }

  const document = BackupSchema.parse({
    manifest: {
      product: "MemoKit",
      formatVersion: 1,
      backupType: "memos",
      generatedAt: now,
      counts: { memos: memos.length, categories: 0, technologies: 0, collections: 0, tags: 0, resources: 0, attachments: 0 },
      files: markdownFiles.map((file) => file.name),
      limitations: [],
    },
    data: {
      ...emptyBackupData(),
      memos,
      technologies: [...new Map(memos.map((memo) => [memo.technology.id, memo.technology])).values()],
      categories: [...new Map(memos.filter((memo) => !memo.technology.category.isSystem).map((memo) => [
        memo.technology.category.id,
        {
          id: memo.technology.category.id,
          name: memo.technology.category.name,
          slug: memo.technology.category.slug,
          description: null,
          iconKey: null,
          color: null,
          isActive: true,
          position: 0,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      ])).values()],
    },
  });
  const hasBlockingRelations = validateRelations(document, issues);
  return { document, issues, invalidCount: issues.length, hasBlockingRelations };
}

export async function parseImportFiles(
  supabase: SupabaseClient,
  ownerId: string,
  files: ImportFile[],
  defaultTechnologyId: string | null,
): Promise<ParsedImport> {
  if (files.length === 0 || files.length > MAX_FILES) {
    throw new Error("Sélectionnez entre 1 et 20 fichiers.");
  }
  if (files.some((file) => file.size === 0 || file.size > MAX_TRANSFER_BYTES)) {
    throw new Error("Chaque fichier doit peser au maximum 4 Mio.");
  }
  const zipFiles = files.filter((file) => matchesExtension(file.name, ".zip"));
  const jsonFiles = files.filter((file) => matchesExtension(file.name, ".json"));
  const markdownFiles = files.filter((file) => isMarkdownName(file.name));
  if (zipFiles.length > 1 || jsonFiles.length > 1 ||
      (zipFiles.length && (jsonFiles.length || markdownFiles.length)) ||
      (jsonFiles.length && markdownFiles.length) ||
      (!zipFiles.length && !jsonFiles.length && !markdownFiles.length)) {
    throw new Error("Importez un seul JSON, un ZIP MemoKit ou jusqu’à 20 fichiers Markdown.");
  }

  if (markdownFiles.length) {
    if (markdownFiles.length > MAX_FILES || files.some((file) => file.size > MAX_MARKDOWN_BYTES)) {
      throw new Error("Chaque fichier Markdown doit peser au maximum 1 Mio, avec 20 fichiers au plus.");
    }
    const parsed = await markdownDocument(
      supabase,
      ownerId,
      files.map((file) => ({ name: file.name, bytes: file.bytes })),
      defaultTechnologyId,
    );
    return {
      document: parsed.document,
      issues: toUniqueIssues(parsed.issues),
      invalidCount: parsed.invalidCount,
      hasBlockingRelations: parsed.hasBlockingRelations,
      attachments: [],
      limitations: [],
    };
  }

  let sourceBytes = files[0].bytes;
  let archiveEntries: Map<string, Uint8Array> | null = null;
  if (zipFiles.length) {
    const entries = readSafeZipEntries(sourceBytes);
    archiveEntries = new Map(entries.map((entry) => [entry.name, entry.bytes]));
    const backupJson = archiveEntries.get("data/backup.json");
    if (backupJson) sourceBytes = backupJson;
    else {
      const markdown = entries.filter((entry) =>
        isMarkdownName(entry.name) &&
        !entry.name.toLowerCase().endsWith("/index.md") &&
        !["readme.md", "index.md"].includes(entry.name.toLowerCase()),
      );
      if (!markdown.length) {
        throw new Error("Le ZIP ne contient ni une sauvegarde MemoKit reconnue ni des fichiers Markdown.");
      }
      if (markdown.length > MAX_FILES || markdown.some((file) => file.bytes.length > MAX_MARKDOWN_BYTES)) {
        throw new Error("Le ZIP contient trop de fichiers Markdown ou un fichier supérieur à 1 Mio.");
      }
      const parsedMarkdown = await markdownDocument(
        supabase,
        ownerId,
        markdown.map((entry) => ({ name: entry.name, bytes: entry.bytes })),
        defaultTechnologyId,
      );
      return {
        document: parsedMarkdown.document,
        issues: toUniqueIssues(parsedMarkdown.issues),
        invalidCount: parsedMarkdown.invalidCount,
        hasBlockingRelations: parsedMarkdown.hasBlockingRelations,
        attachments: [],
        limitations: [],
      };
    }
  }

  let raw: unknown;
  try {
    raw = JSON.parse(decodeUtf8(sourceBytes));
  } catch {
    throw new Error("Le fichier JSON est invalide ou n’est pas encodé en UTF-8.");
  }
  const parsed = parseBackupDocument(raw);
  if (!parsed.document) {
    return {
      document: null,
      issues: toUniqueIssues(parsed.issues),
      invalidCount: Math.max(parsed.invalidCount, 1),
      hasBlockingRelations: true,
      attachments: [],
      limitations: [],
    };
  }
  const issues = [...parsed.issues];
  const preRelationIssueCount = issues.length;
  const hasBlockingRelations = validateRelations(parsed.document, issues);

  const attachments: ParsedImport["attachments"] = [];
  const validAttachments = [];
  for (const [index, attachment] of parsed.document.data.attachments.entries()) {
    const bytes = attachment.archivePath ? archiveEntries?.get(attachment.archivePath) : null;
    if (!bytes) {
      issues.push(issue("Pièces jointes", "archivePath", "Le fichier joint est absent de l’archive; il ne sera pas restauré.", index));
      continue;
    }
    if (bytes.length !== attachment.sizeBytes) {
      issues.push(issue("Pièces jointes", "sizeBytes", "La taille du fichier joint ne correspond pas au manifeste.", index));
      continue;
    }
    const validationError = validateAttachment(attachment.mimeType, bytes);
    if (validationError) {
      issues.push(issue("Pièces jointes", "mimeType", validationError, index));
      continue;
    }
    attachments.push({
      sourceId: attachment.id,
      archivePath: attachment.archivePath!,
      memoId: attachment.memoId,
      originalFilename: attachment.originalFilename,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      bytes,
    });
    validAttachments.push(attachment);
  }

  const document = BackupSchema.parse({
    ...parsed.document,
    data: {
      ...parsed.document.data,
      attachments: validAttachments,
    },
  });
  if (archiveEntries) {
    const expectedPaths = new Set(validAttachments.map((attachment) => attachment.archivePath));
    for (const name of archiveEntries.keys()) {
      if (name.startsWith("attachments/") && !expectedPaths.has(name)) {
        issues.push(issue("Pièces jointes", name, "Le fichier joint n’est référencé par aucune métadonnée; il sera ignoré."));
      }
      if (
        !["README.md", "manifest.json", "data/backup.json", "markdown/index.md"].includes(name) &&
        !name.startsWith("markdown/memos/") &&
        !name.startsWith("attachments/")
      ) {
        issues.push(issue("Archive", name, "Fichier non pris en charge; il ne sera pas importé."));
      }
    }
  }

  return {
    document,
    issues: toUniqueIssues(issues),
    invalidCount: parsed.invalidCount + issues.length - preRelationIssueCount,
    hasBlockingRelations,
    attachments,
    limitations: [],
  };
}

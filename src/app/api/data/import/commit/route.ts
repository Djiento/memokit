import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  getMissingRequiredOfficialTechnologySlugs,
  getSelectableTechnology,
  parseImportFiles,
} from "@/features/data-transfer/import";
import {
  MAX_TRANSFER_BYTES,
  safeMarkdownFilename,
} from "@/features/data-transfer/format";
import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FORM_BYTES = MAX_TRANSFER_BYTES + 32 * 1024;
const reportSchema = z.object({
  memosInserted: z.number().int().nonnegative(),
  memosSkipped: z.number().int().nonnegative(),
  resourcesInserted: z.number().int().nonnegative(),
  resourcesSkipped: z.number().int().nonnegative(),
  attachmentsInserted: z.number().int().nonnegative(),
  preferencesRestored: z.boolean(),
}).strict();

async function readBoundedBody(request: Request, limit: number): Promise<ArrayBuffer | null> {
  const reader = request.body?.getReader();
  if (!reader) return new ArrayBuffer(0);

  const chunks: Uint8Array[] = [];
  let totalSize = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalSize += value.byteLength;
    if (totalSize > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(totalSize);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer;
}

function respond(message: string, status = 400) {
  return NextResponse.json({ message }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function cleanupUnregisteredFiles(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ownerId: string,
  paths: string[],
) {
  if (!paths.length) return { failures: [], lookupFailed: false };
  const { data, error: lookupError } = await supabase
    .from("memo_attachments")
    .select("storage_path")
    .eq("owner_id", ownerId)
    .in("storage_path", paths);
  if (lookupError) return { failures: [], lookupFailed: true };
  const registered = new Set((data ?? []).map((attachment) => attachment.storage_path));
  const unregistered = paths.filter((path) => !registered.has(path));
  if (!unregistered.length) return { failures: [], lookupFailed: false };
  const { error } = await supabase.storage.from("memo-attachments").remove(unregistered);
  return { failures: error ? unregistered : [], lookupFailed: false };
}

function importFilename(value: string) {
  return safeMarkdownFilename(value).slice(0, 100) || "attachment";
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return respond("Origine de requête invalide.", 403);
  }
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    return respond("Le formulaire de restauration est invalide.", 415);
  }
  const contentLength = request.headers.get("content-length");
  if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_FORM_BYTES)) {
    return respond("La requête de restauration dépasse 4 Mio.", 413);
  }
  if (!hasSupabaseEnv()) return respond("Le service de données n’est pas configuré.", 503);

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user?.email_confirmed_at) return respond("Votre session a expiré ou votre adresse n’est pas confirmée.", 401);

  let body: ArrayBuffer | null;
  try {
    body = await readBoundedBody(request, MAX_FORM_BYTES);
  } catch {
    return respond("Impossible de lire les fichiers sélectionnés.", 400);
  }
  if (!body) return respond("La requête de restauration dépasse 4 Mio.", 413);

  let formData: FormData;
  try {
    formData = await new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body,
    }).formData();
  } catch {
    return respond("Le formulaire de restauration est invalide.", 400);
  }

  const fileEntries = formData.getAll("files");
  if (!fileEntries.length || fileEntries.some((file) => !(file instanceof File))) {
    return respond("Sélectionnez un fichier d’importation pris en charge.");
  }
  const defaultTechnologyId = formData.get("defaultTechnologyId");
  const restorePreferences = formData.get("restorePreferences") === "true";
  const allowPublicMemos = formData.get("allowPublicMemos") === "true";
  if (
    (defaultTechnologyId !== null && typeof defaultTechnologyId !== "string") ||
    (typeof defaultTechnologyId === "string" && defaultTechnologyId && !z.uuid().safeParse(defaultTechnologyId).success)
  ) {
    return respond("La technologie de remplacement est invalide.");
  }

  const uploadedPaths: string[] = [];
  let databaseCommitted = false;
  let restoreAttempted = false;
  try {
    const files = await Promise.all(fileEntries.map(async (file) => {
      if (!(file instanceof File)) throw new Error("Un fichier importé est invalide.");
      return {
        name: file.name,
        type: file.type,
        size: file.size,
        bytes: new Uint8Array(await file.arrayBuffer()),
      };
    }));
    const parsed = await parseImportFiles(
      supabase,
      userData.user.id,
      files,
      typeof defaultTechnologyId === "string" ? defaultTechnologyId : null,
    );
    if (!parsed.document) {
      return respond("Le fichier ne contient aucun élément valide à restaurer.");
    }
    if (parsed.hasBlockingRelations) {
      return respond("Certaines relations de la sauvegarde sont incohérentes; aucune modification n’a été effectuée.");
    }
    const defaultTechnologyValue = typeof defaultTechnologyId === "string" && defaultTechnologyId
      ? defaultTechnologyId
      : null;
    const fallbackTechnology = defaultTechnologyValue
      ? await getSelectableTechnology(supabase, userData.user.id, defaultTechnologyValue)
      : null;
    if (defaultTechnologyValue && !fallbackTechnology) {
      return respond("La technologie de remplacement n’est pas accessible à votre compte.");
    }
    const missingOfficialSlugs = await getMissingRequiredOfficialTechnologySlugs(
      supabase,
      parsed.document,
    );
    if (missingOfficialSlugs.length && !fallbackTechnology) {
      return respond(
        `Technologie(s) officielle(s) indisponible(s) : ${missingOfficialSlugs.join(", ")}. Choisissez une technologie de remplacement.`,
      );
    }
    if (!parsed.document.data.memos.length &&
        !parsed.document.data.library.entries.length &&
        !parsed.document.data.library.personalResources.length &&
        !parsed.document.data.categories.length &&
        !parsed.document.data.technologies.length &&
        !parsed.document.data.collections.length &&
        !parsed.document.data.tags.length &&
        !parsed.document.data.preferences) {
      return respond("Le fichier ne contient aucune donnée restaurable.");
    }
    if (
      !allowPublicMemos &&
      parsed.document.data.memos.some((memo) => memo.visibility === "PUBLIC")
    ) {
      return respond("Confirmez explicitement la restauration des mémos publics.");
    }

    const storedAttachments = [];
    for (const attachment of parsed.attachments) {
      const path = `${userData.user.id}/imports/${randomUUID()}/${randomUUID()}-${importFilename(attachment.originalFilename)}`;
      const { error } = await supabase.storage
        .from("memo-attachments")
        .upload(path, Buffer.from(attachment.bytes), {
          contentType: attachment.mimeType,
          upsert: false,
        });
      if (error) {
        throw new Error(`Impossible de charger la pièce jointe « ${attachment.originalFilename} ».`);
      }
      uploadedPaths.push(path);
      storedAttachments.push({
        sourceId: attachment.sourceId,
        memoId: attachment.memoId,
        storagePath: path,
        originalFilename: attachment.originalFilename,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
      });
    }

    const backupForRestore: Json = JSON.parse(JSON.stringify({
      ...parsed.document,
      data: {
        ...parsed.document.data,
        attachments: storedAttachments,
      },
    }));
    restoreAttempted = true;
    const { data: restoreResult, error: restoreError } = await supabase.rpc("restore_user_backup", {
      p_backup: backupForRestore,
      p_default_technology_id: fallbackTechnology?.id ?? null,
      p_restore_preferences: restorePreferences,
      p_allow_public_memos: allowPublicMemos,
    });
    if (restoreError) {
      const cleanup = await cleanupUnregisteredFiles(supabase, userData.user.id, uploadedPaths);
      const migrationMissing = restoreError.code === "PGRST202" || restoreError.code === "42883";
      const message = migrationMissing
        ? "La restauration transactionnelle nécessite la migration Phase 12. Elle n’a pas été appliquée automatiquement."
        : "La restauration a échoué et les changements de base ont été annulés.";
      return respond(
        cleanup.lookupFailed
          ? `${message} La vérification des fichiers temporaires a échoué; ils ont été conservés pour protéger toute référence existante.`
          : cleanup.failures.length
            ? `${message} Le nettoyage de ${cleanup.failures.length} fichier(s) temporaire(s) a aussi échoué.`
          : message,
        migrationMissing ? 503 : 400,
      );
    }
    databaseCommitted = true;

    const report = reportSchema.safeParse(restoreResult);
    const cleanup = await cleanupUnregisteredFiles(supabase, userData.user.id, uploadedPaths);
    const cleanupWarning = cleanup.lookupFailed || cleanup.failures.length
      ? "La restauration est terminée, mais certains fichiers temporaires n’ont pas pu être nettoyés."
      : null;

    return NextResponse.json({
      ok: true,
      report: report.success ? report.data : null,
      reportUnavailable: !report.success,
      cleanupWarning,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (databaseCommitted) {
      return respond("La restauration a été enregistrée, mais son rapport final n’a pas pu être préparé.", 500);
    }
    const cleanup = restoreAttempted
      ? await cleanupUnregisteredFiles(supabase, userData.user.id, uploadedPaths)
      : await (async () => {
          if (!uploadedPaths.length) return { failures: [], lookupFailed: false };
          const { error: removeError } = await supabase.storage.from("memo-attachments").remove(uploadedPaths);
          return { failures: removeError ? uploadedPaths : [], lookupFailed: false };
        })();
    const message = error instanceof Error ? error.message : "La restauration a échoué.";
    return respond(
      cleanup.lookupFailed
        ? `${message} La vérification des fichiers temporaires a échoué; ils ont été conservés pour protéger toute référence existante.`
        : cleanup.failures.length
          ? `${message} Le nettoyage de ${cleanup.failures.length} fichier(s) temporaire(s) a aussi échoué.`
        : message,
      message.includes("dépasse") || message.includes("Mio") ? 413 : 400,
    );
  }
}

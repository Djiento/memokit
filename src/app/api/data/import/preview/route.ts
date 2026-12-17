import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  getMissingRequiredOfficialTechnologySlugs,
  getSelectableTechnology,
  parseImportFiles,
} from "@/features/data-transfer/import";
import { MAX_TRANSFER_BYTES } from "@/features/data-transfer/format";
import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FORM_BYTES = MAX_TRANSFER_BYTES + 32 * 1024;
const MAX_FILES = 20;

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

function normalizeMemoValue(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("fr");
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return respond("Origine de requête invalide.", 403);
  }
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    return respond("Sélectionnez un fichier à analyser.", 415);
  }
  const contentLength = request.headers.get("content-length");
  if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_FORM_BYTES)) {
    return respond("La requête d’importation dépasse 4 Mio.", 413);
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
  if (!body) return respond("La requête d’importation dépasse 4 Mio.", 413);

  let formData: FormData;
  try {
    formData = await new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body,
    }).formData();
  } catch {
    return respond("Le formulaire d’importation est invalide.", 400);
  }

  const selectedFiles = formData.getAll("files");
  if (
    selectedFiles.length === 0 ||
    selectedFiles.length > MAX_FILES ||
    selectedFiles.some((file) => !(file instanceof File))
  ) {
    return respond("Sélectionnez entre 1 et 20 fichiers pris en charge.");
  }
  const defaultTechnology = formData.get("defaultTechnologyId");
  if (defaultTechnology !== null && typeof defaultTechnology !== "string") {
    return respond("La technologie par défaut est invalide.");
  }
  if (defaultTechnology && !z.uuid().safeParse(defaultTechnology).success) {
    return respond("La technologie sélectionnée est invalide.");
  }

  try {
    const files = await Promise.all(selectedFiles.map(async (file) => {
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
      typeof defaultTechnology === "string" ? defaultTechnology : null,
    );
    const document = parsed.document;
    const defaultTechnologyValue = typeof defaultTechnology === "string" && defaultTechnology
      ? defaultTechnology
      : null;
    const fallbackTechnology = defaultTechnologyValue
      ? await getSelectableTechnology(supabase, userData.user.id, defaultTechnologyValue)
      : null;
    if (defaultTechnologyValue && !fallbackTechnology) {
      return respond("La technologie par défaut n’est pas accessible à votre compte.", 400);
    }
    const missingOfficialSlugs = await getMissingRequiredOfficialTechnologySlugs(supabase, document);
    const incomingMemos = document?.data.memos ?? [];
    let existingRows: Array<{
      id: string;
      title: string;
      memo_type: string;
      content: string;
      technology_id: string;
      collection_id: string | null;
    }> = [];
    let existingCount = 0;
    let existingTechnologyRows: Array<{ id: string; slug: string }> = [];
    let existingCollectionRows: Array<{ id: string; slug: string }> = [];
    if (incomingMemos.length) {
      const { data, error, count } = await supabase
        .from("memos")
        .select("id, title, memo_type, content, technology_id, collection_id", { count: "exact" })
        .eq("owner_id", userData.user.id)
        .order("id")
        .range(0, 1999);
      if (error) return respond("Impossible d’analyser les conflits avec vos mémos existants.", 500);
      existingRows = data ?? [];
      existingCount = count ?? existingRows.length;
      const technologyIds = [...new Set(existingRows.map((memo) => memo.technology_id))];
      const collectionIds = [...new Set(existingRows.flatMap((memo) => memo.collection_id ? [memo.collection_id] : []))];
      const [technologies, collections] = await Promise.all([
        technologyIds.length
          ? supabase.from("technologies").select("id, slug").in("id", technologyIds)
          : Promise.resolve({ data: [], error: null }),
        collectionIds.length
          ? supabase.from("collections").select("id, slug").eq("owner_id", userData.user.id).in("id", collectionIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (technologies.error || collections.error) {
        return respond("Impossible de vérifier les associations de vos mémos existants.", 500);
      }
      existingTechnologyRows = technologies.data ?? [];
      existingCollectionRows = collections.data ?? [];
    }

    const existingById = new Map(existingRows.map((memo) => [memo.id, memo]));
    const normalizedMemoSignature = (memo: {
      title: string;
      memoType?: string;
      memo_type?: string;
      content: string;
      technology: { slug: string };
      collection: { slug: string } | null;
    }) => [
      normalizeMemoValue(memo.title),
      memo.memoType ?? memo.memo_type ?? "",
      memo.content,
      memo.technology.slug,
      memo.collection?.slug ?? "",
    ].join("\u0000");
    const technologySlugById = new Map(existingTechnologyRows.map((technology) => [technology.id, technology.slug]));
    const collectionSlugById = new Map(existingCollectionRows.map((collection) => [collection.id, collection.slug]));
    const existingSignatures = new Map<string, typeof existingRows>();
    for (const row of existingRows) {
      const signature = [
        normalizeMemoValue(row.title),
        row.memo_type,
        row.content,
        technologySlugById.get(row.technology_id) ?? "",
        collectionSlugById.get(row.collection_id ?? "") ?? "",
      ].join("\u0000");
      existingSignatures.set(signature, [...(existingSignatures.get(signature) ?? []), row]);
    }
    const matches = incomingMemos.map((memo) => {
      if (existingById.has(memo.id)) {
        const matched = existingById.get(memo.id)!;
        return { sourceId: memo.id, title: memo.title, match: "same-id", existingTitle: matched.title };
      }
      const signature = normalizedMemoSignature(memo);
      const exact = existingSignatures.get(signature)?.[0];
      if (exact) {
        return { sourceId: memo.id, title: memo.title, match: "exact", existingTitle: exact.title };
      }
      const sameTitleAndType = existingRows.find((row) =>
        normalizeMemoValue(row.title) === normalizeMemoValue(memo.title) &&
        row.memo_type === memo.memoType,
      );
      return {
        sourceId: memo.id,
        title: memo.title,
        match: sameTitleAndType ? "possible" : "new",
        existingTitle: sameTitleAndType?.title ?? null,
      };
    });

    const counts = {
      memos: incomingMemos.length,
      categories: document?.data.categories.length ?? 0,
      technologies: document?.data.technologies.length ?? 0,
      collections: document?.data.collections.length ?? 0,
      tags: document?.data.tags.length ?? 0,
      resources: document
        ? new Set([
            ...document.data.library.entries.map((entry) => entry.resourceId),
            ...document.data.library.personalResources.map((resource) => resource.id),
          ]).size
        : 0,
      attachments: parsed.attachments.length,
      invalid: parsed.invalidCount,
      duplicates: matches.filter((match) => match.match === "same-id" || match.match === "exact").length,
      possibleConflicts: matches.filter((match) => match.match === "possible").length,
    };
    const warnings = [
      ...(incomingMemos.some((memo) => memo.visibility === "PUBLIC")
        ? ["Certains mémos importés sont publics et peuvent rester visibles publiquement."]
        : []),
      ...(document?.manifest.backupType !== "complete"
        ? ["Cette importation ne contient pas une sauvegarde ZIP complète."]
        : []),
      ...(existingCount > existingRows.length
        ? ["La recherche de doublons a été limitée aux 2 000 premiers mémos; certains conflits potentiels peuvent ne pas être détectés."]
        : []),
      ...parsed.limitations,
      ...(missingOfficialSlugs.length && !fallbackTechnology
        ? [`Technologie(s) officielle(s) indisponible(s) : ${missingOfficialSlugs.join(", ")}. Choisissez une technologie par défaut pour les remplacer.`]
        : missingOfficialSlugs.length
          ? [`Les technologies officielles manquantes seront remplacées par « ${fallbackTechnology!.name} ».`]
          : []),
      ...(parsed.hasBlockingRelations
        ? ["Certaines relations sont incohérentes; corrigez le fichier ou choisissez une technologie de remplacement."]
        : []),
    ];

    return NextResponse.json({
      counts,
      issues: parsed.issues,
      matches,
      warnings,
      canImport: Boolean(document && !parsed.hasBlockingRelations &&
        (!missingOfficialSlugs.length || fallbackTechnology) && (
        document.data.memos.length ||
        document.data.categories.length ||
        document.data.technologies.length ||
        document.data.collections.length ||
        document.data.tags.length ||
        document.data.library.entries.length ||
        document.data.library.personalResources.length ||
        document.data.preferences
      )),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "L’analyse de l’importation a échoué.";
    const status = message.includes("dépasse") || message.includes("Mio") ? 413 : 400;
    return respond(message, status);
  }
}

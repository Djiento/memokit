import { NextResponse, type NextRequest } from "next/server";
import { zipSync } from "fflate";

import { MAX_ARCHIVE_ENTRIES, MAX_TRANSFER_BYTES } from "@/features/data-transfer/format";
import { buildMarkdownIndex, buildBackup, parseExportFilters } from "@/features/data-transfer/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const readme = [
  "# Sauvegarde MemoKit",
  "",
  "Cette archive contient un export versionné de vos données MemoKit.",
  "Le fichier `manifest.json` décrit les éléments inclus et leurs limites.",
  "Les mémos Markdown sont dans `markdown/memos/`; les fichiers joints sont dans `attachments/`.",
  "Pour restaurer les données, ouvrez Paramètres → Mes données et sélectionnez cette archive.",
  "La restauration affiche une prévisualisation et ne modifie rien avant confirmation.",
  "",
].join("\n");

function downloadResponse(bytes: Uint8Array, filename: string, type: string) {
  const body = new Uint8Array(bytes.byteLength);
  body.set(bytes);
  return new Response(body.buffer, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ message }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function dateSuffix() {
  return new Date().toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user?.email_confirmed_at) {
    return errorResponse("Votre session a expiré. Reconnectez-vous.", 401);
  }

  const format = request.nextUrl.searchParams.get("format");
  if (format !== "json" && format !== "markdown" && format !== "zip") {
    return errorResponse("Choisissez un format d’export pris en charge.");
  }

  let filters;
  try {
    filters = parseExportFilters(request.nextUrl);
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Les filtres d’export sont invalides.");
  }

  try {
    const backup = await buildBackup(
      supabase,
      userData.user.id,
      filters,
      format === "zip",
    );
    if (format === "json") {
      return downloadResponse(
        new TextEncoder().encode(backup.json),
        `MemoKit-Memos-${dateSuffix()}.json`,
        "application/json; charset=utf-8",
      );
    }

    const markdown = buildMarkdownIndex(backup.document.data.memos);
    if (format === "markdown") {
      if (markdown.files.length + 2 > MAX_ARCHIVE_ENTRIES) {
        return errorResponse("L’archive Markdown dépasserait 100 fichiers. Réduisez la sélection.", 413);
      }
      const encoder = new TextEncoder();
      const entries: Record<string, Uint8Array> = {
        "README.md": encoder.encode("# Export Markdown MemoKit\n\nOuvrez `markdown/index.md` pour parcourir les mémos.\n"),
        "markdown/index.md": encoder.encode(markdown.index),
      };
      for (const file of markdown.files) entries[file.filename] = encoder.encode(file.content);
      const bytes = zipSync(entries, { level: 6 });
      if (bytes.byteLength > MAX_TRANSFER_BYTES) {
        return errorResponse("L’export Markdown dépasse 4 Mio. Réduisez la sélection; aucun fichier incomplet n’a été généré.", 413);
      }
      return downloadResponse(bytes, `MemoKit-Markdown-${dateSuffix()}.zip`, "application/zip");
    }

    const files = [
      "README.md",
      "manifest.json",
      "data/backup.json",
      "markdown/index.md",
      ...markdown.files.map((file) => file.filename),
      ...backup.attachmentFiles.map((file) => file.path),
    ];
    if (files.length > MAX_ARCHIVE_ENTRIES) {
      return errorResponse("La sauvegarde ZIP dépasserait 100 fichiers. Réduisez la sélection.", 413);
    }
    const manifest = { ...backup.document.manifest, files };
    const document = { ...backup.document, manifest };
    const json = JSON.stringify(document, null, 2);
    if (new TextEncoder().encode(json).byteLength > MAX_TRANSFER_BYTES) {
      return errorResponse("Les données dépassent 4 Mio. Aucun ZIP incomplet n’a été généré.", 413);
    }

    const encoder = new TextEncoder();
    const entries: Record<string, Uint8Array> = {
      "README.md": encoder.encode(readme),
      "manifest.json": encoder.encode(JSON.stringify(manifest, null, 2)),
      "data/backup.json": encoder.encode(json),
      "markdown/index.md": encoder.encode(markdown.index),
    };
    for (const file of markdown.files) entries[file.filename] = encoder.encode(file.content);
    for (const file of backup.attachmentFiles) entries[file.path] = file.bytes;

    const bytes = zipSync(entries, { level: 6 });
    if (bytes.byteLength > MAX_TRANSFER_BYTES) {
      return errorResponse("La sauvegarde ZIP dépasse 4 Mio. Aucun fichier incomplet n’a été généré.", 413);
    }
    return downloadResponse(bytes, `MemoKit-Backup-${dateSuffix()}.zip`, "application/zip");
  } catch (error) {
    const message = error instanceof Error ? error.message : "L’export n’a pas pu être généré.";
    const status = message.includes("dépasse") || message.includes("Mio") ? 413 : 500;
    return errorResponse(message, status);
  }
}

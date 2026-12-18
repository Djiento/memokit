import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import type { Json } from "@/types/database.types";
import { createClient } from "@/lib/supabase/server";
import { isRetryableSupabaseAuthError } from "@/lib/supabase/auth-errors";

const uuid = z.uuid();
const localMemoPayload = z.object({
  client_id: uuid.nullable(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).nullable(),
  memo_type: z.enum(["COMMAND", "CODE", "CONFIGURATION", "PROCEDURE", "NOTE", "SQL", "SHORTCUT"]),
  content: z.string().min(1),
  code_language: z.string().max(80).nullable(),
  technology_id: uuid,
  collection_id: uuid.nullable(),
  visibility: z.enum(["PRIVATE", "UNLISTED", "PUBLIC"]),
  published_at: z.iso.datetime({ offset: true }).nullable(),
  tags: z.array(z.object({
    name: z.string().trim().min(1).max(50),
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(),
  })).max(100),
  isFavorite: z.boolean(),
}).strict();
const operation = z.discriminatedUnion("operation", [
  z.object({
    id: uuid, deviceId: uuid, memoId: uuid, operation: z.literal("CREATE"),
    baseRevision: z.literal(0), payload: localMemoPayload,
  }).strict(),
  z.object({
    id: uuid, deviceId: uuid, memoId: uuid, operation: z.literal("UPDATE"),
    baseRevision: z.number().int().min(0), payload: localMemoPayload,
  }).strict(),
  z.object({
    id: uuid, deviceId: uuid, memoId: uuid, operation: z.literal("DELETE"),
    baseRevision: z.number().int().min(0),
    payload: z.object({ deleted_at: z.iso.datetime({ offset: true }) }).strict(),
  }).strict(),
  z.object({
    id: uuid, deviceId: uuid, memoId: uuid, operation: z.literal("FAVORITE"),
    baseRevision: z.number().int().min(0),
    payload: z.object({ isFavorite: z.boolean() }).strict(),
  }).strict(),
]);

const syncRequest = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("sync"),
    accountId: uuid,
    deviceId: uuid,
    deviceName: z.string().trim().min(1).max(80),
    operations: z.array(operation).max(25),
  }),
  z.object({ action: z.literal("ack"), accountId: uuid, deviceId: uuid, cursor: z.number().int().min(0) }),
  z.object({ action: z.literal("rename-device"), accountId: uuid, deviceId: uuid, name: z.string().trim().min(1).max(80) }),
  z.object({ action: z.literal("revoke-device"), accountId: uuid, deviceId: uuid }),
  z.object({
    action: z.literal("resolve-conflict"),
    accountId: uuid,
    deviceId: uuid,
    conflictId: uuid,
    operationId: uuid,
    choice: z.enum(["LOCAL", "REMOTE"]),
    localPayload: localMemoPayload.optional(),
  }),
]);

class RequestBodyTooLargeError extends Error {}

async function readJsonBody(request: NextRequest): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Request body is missing.");

  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 750_000) throw new RequestBodyTooLargeError();
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function toJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

function objectValue(value: Json | null) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}

async function authenticatedClient() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    return {
      response: isRetryableSupabaseAuthError(error)
        ? json({ message: "La session Supabase est temporairement inaccessible.", retryable: true }, 503)
        : json({ message: "La session a expiré ou doit être renouvelée." }, 401),
    };
  }
  if (!data.user) {
    return { response: json({ message: "Authentification requise." }, 401) };
  }
  return { supabase, userId: data.user.id };
}

export async function GET() {
  const auth = await authenticatedClient();
  if ("response" in auth) return auth.response;

  const [devices, conflicts] = await Promise.all([
    auth.supabase.rpc("sync_list_devices"),
    auth.supabase.rpc("sync_list_conflicts"),
  ]);
  if (devices.error || conflicts.error) {
    return json({ message: "L’état de synchronisation n’est pas disponible. Vérifiez que la migration Phase 14 est appliquée." }, 503);
  }
  return json({ devices: devices.data, conflicts: conflicts.data });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  let validOrigin = false;
  try {
    validOrigin = Boolean(origin) && new URL(origin as string).origin === new URL(request.url).origin;
  } catch {
    validOrigin = false;
  }
  if (!validOrigin) {
    return json({ message: "Origine de requête non autorisée." }, 403);
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return json({ message: "La requête de synchronisation est trop volumineuse." }, 413);
    }
    return json({ message: "La requête de synchronisation est invalide." }, 400);
  }
  const parsed = syncRequest.safeParse(body);
  if (!parsed.success) return json({ message: "Les données de synchronisation ne sont pas valides." }, 400);
  const input = parsed.data;

  const auth = await authenticatedClient();
  if ("response" in auth) return auth.response;
  if (input.accountId !== auth.userId) {
    return json({ message: "Le compte actif a changé. Rechargez la page avant de synchroniser." }, 409);
  }
  const { supabase } = auth;

  if (input.action === "sync") {
    if (input.operations.some((item) => item.deviceId !== input.deviceId)) {
      return json({ message: "Une opération appartient à une autre installation." }, 400);
    }

    const registration = await supabase.rpc("sync_register_device", {
      p_device_id: input.deviceId,
      p_name: input.deviceName,
    });
    if (registration.error) return json({ message: "L’appareil n’a pas pu être enregistré. Vérifiez que la migration Phase 14 est appliquée." }, 503);
    const registrationResult = objectValue(registration.data);
    if (registrationResult?.ok !== true) {
      return json({ message: "Cet appareil a été révoqué. Il ne peut plus synchroniser.", revoked: true }, 409);
    }

    let results: Json = { results: [] };
    if (input.operations.length > 0) {
      const operations = input.operations.map(({ id, memoId, operation: kind, baseRevision, payload: content }) => ({
        id, memoId, operation: kind, baseRevision, payload: content,
      }));
      const pushed = await supabase.rpc("sync_push", {
        p_device_id: input.deviceId,
        p_operations: toJson(operations),
      });
      if (pushed.error) {
        return json({ message: "L’envoi a échoué. Les opérations locales sont conservées.", retryable: true }, 503);
      }
      results = pushed.data;
    }

    const pulled = await supabase.rpc("sync_pull", {
      p_device_id: input.deviceId,
      p_limit: 100,
    });
    if (pulled.error) {
      return json({ message: "La réception des changements a échoué. Les opérations locales sont conservées.", retryable: true }, 503);
    }
    return json({ results, page: pulled.data });
  }

  if (input.action === "ack") {
    const acknowledged = await supabase.rpc("sync_ack", {
      p_device_id: input.deviceId,
      p_cursor: input.cursor,
    });
    if (acknowledged.error) return json({ message: "Le curseur de synchronisation n’a pas pu être confirmé." }, 503);
    return json({ cursor: acknowledged.data });
  }

  if (input.action === "rename-device") {
    const renamed = await supabase.rpc("sync_register_device", {
      p_device_id: input.deviceId,
      p_name: input.name,
    });
    if (renamed.error) return json({ message: "Le nom de l’appareil n’a pas pu être enregistré." }, 503);
    const result = objectValue(renamed.data);
    if (result?.ok !== true) return json({ message: "Cet appareil a été révoqué.", revoked: true }, 409);
    return json({ device: renamed.data });
  }

  if (input.action === "revoke-device") {
    const revoked = await supabase.rpc("sync_revoke_device", { p_device_id: input.deviceId });
    if (revoked.error) return json({ message: "L’appareil n’a pas pu être révoqué." }, 503);
    return json({ result: revoked.data });
  }

  const resolution = await supabase.rpc("sync_resolve_conflict", {
    p_device_id: input.deviceId,
    p_conflict_id: input.conflictId,
    p_choice: input.choice,
    p_operation_id: input.operationId,
    p_local_payload: input.choice === "LOCAL" ? toJson(input.localPayload) : null,
  });
  if (resolution.error) return json({ message: "Le conflit n’a pas pu être résolu." }, 503);
  return json({ result: resolution.data });
}

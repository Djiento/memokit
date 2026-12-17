import { NextResponse, type NextRequest } from "next/server";

import { MAX_AVATAR_BYTES, validateAvatarFile } from "@/features/settings/avatar-validation";
import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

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

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ message: "Origine de requête invalide." }, { status: 403 });
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength && !/^\d+$/.test(contentLength)) {
    return NextResponse.json({ message: "Taille de requête invalide." }, { status: 400 });
  }
  if (contentLength && Number(contentLength) > MAX_AVATAR_BYTES + 8192) {
    return NextResponse.json({ message: "L’image ne peut pas dépasser 2 Mo." }, { status: 413 });
  }
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    return NextResponse.json({ message: "Format de requête invalide." }, { status: 415 });
  }
  if (!hasSupabaseEnv()) {
    return NextResponse.json({ message: "Le stockage Supabase n’est pas configuré." }, { status: 503 });
  }

  let requestBody: ArrayBuffer | null;
  try {
    requestBody = await readBoundedBody(request, MAX_AVATAR_BYTES + 8192);
  } catch {
    return NextResponse.json({ message: "Impossible de lire le formulaire d’image." }, { status: 400 });
  }
  if (!requestBody) {
    return NextResponse.json({ message: "L’image ne peut pas dépasser 2 Mo." }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: requestBody,
    }).formData();
  } catch {
    return NextResponse.json({ message: "Formulaire d’image invalide." }, { status: 400 });
  }

  const file = formData.get("avatar");
  if (!(file instanceof File)) {
    return NextResponse.json({ message: "Sélectionnez une image JPEG, PNG ou WebP." }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_AVATAR_BYTES) {
    return NextResponse.json({ message: "L’image doit peser entre 1 octet et 2 Mo." }, { status: 413 });
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return NextResponse.json({ message: "Impossible de lire le fichier image." }, { status: 400 });
  }
  const validationError = validateAvatarFile(file.type, file.size, bytes);
  if (validationError === "type") {
    return NextResponse.json({ message: "Seules les images JPEG, PNG et WebP sont acceptées." }, { status: 415 });
  }
  if (validationError === "size") {
    return NextResponse.json({ message: "L’image doit peser entre 1 octet et 2 Mo." }, { status: 413 });
  }
  if (validationError === "content") {
    return NextResponse.json({ message: "Le contenu du fichier ne correspond pas à son type d’image." }, { status: 415 });
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return NextResponse.json({ message: "Votre session a expiré. Reconnectez-vous." }, { status: 401 });
  }

  const storagePath = `${userData.user.id}/avatar`;
  const { error: uploadError } = await supabase.storage
    .from("memokit-profile-avatars")
    .upload(storagePath, bytes, { contentType: file.type, upsert: true });

  if (uploadError) {
    return NextResponse.json(
      { message: "Impossible de charger l’image. Vérifiez que la migration de stockage des avatars est appliquée." },
      { status: 500 },
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .update({ avatar_path: storagePath, updated_at: new Date().toISOString() })
    .eq("id", userData.user.id)
    .select("id")
    .maybeSingle();

  if (profileError || !profile) {
    return NextResponse.json({ message: "L’image a été chargée, mais le profil n’a pas pu être mis à jour." }, { status: 500 });
  }

  const { data: signedUrl, error: signedUrlError } = await supabase.storage
    .from("memokit-profile-avatars")
    .createSignedUrl(storagePath, 3600);

  if (signedUrlError) {
    return NextResponse.json({ message: "Image enregistrée; actualisez la page pour la recharger." }, { status: 500 });
  }

  return NextResponse.json({ avatarUrl: signedUrl.signedUrl });
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuthenticatedMemoContext } from "@/features/memos/server";
import { memoSchema, type MemoFormState } from "@/features/memos/validation";

function getFieldErrors(error: { flatten: () => { fieldErrors: Record<string, string[]> } }) {
  return error.flatten().fieldErrors;
}

function parseForm(formData: FormData) {
  return memoSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    memoType: formData.get("memoType"),
    content: formData.get("content"),
    codeLanguage: formData.get("codeLanguage"),
    categoryId: formData.get("categoryId"),
    technologyId: formData.get("technologyId"),
    collectionId: formData.get("collectionId"),
    visibility: formData.get("visibility"),
    tags: formData.get("tags"),
  });
}

async function validateAssociations(
  supabase: Awaited<ReturnType<typeof getAuthenticatedMemoContext>>["supabase"],
  ownerId: string,
  values: {
    categoryId: string;
    technologyId: string;
    collectionId: string;
  },
) {
  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id, owner_id, is_system, is_active, deleted_at")
    .eq("id", values.categoryId)
    .maybeSingle();
  if (categoryError || !category || !category.is_active || category.deleted_at) {
    return "La catégorie sélectionnée n’est plus disponible.";
  }
  if ((category.owner_id === null) !== category.is_system) {
    return "La catégorie sélectionnée n’est pas valide.";
  }
  if (category.owner_id !== null && category.owner_id !== ownerId) {
    return "Cette catégorie ne vous appartient pas.";
  }

  const { data: technology, error: technologyError } = await supabase
    .from("technologies")
    .select("id, category_id, owner_id, is_system, is_active, deleted_at")
    .eq("id", values.technologyId)
    .maybeSingle();
  if (technologyError || !technology || !technology.is_active || technology.deleted_at) {
    return "La technologie sélectionnée n’est plus disponible.";
  }
  if (technology.category_id !== category.id) {
    return "La technologie ne correspond pas à la catégorie sélectionnée.";
  }
  if ((technology.owner_id === null) !== technology.is_system) {
    return "La technologie sélectionnée n’est pas valide.";
  }
  if (technology.owner_id !== null && technology.owner_id !== ownerId) {
    return "Cette technologie ne vous appartient pas.";
  }
  if (technology.owner_id === null) {
    const { data: selectedTechnology, error: selectionError } = await supabase
      .from("user_technologies")
      .select("technology_id")
      .eq("owner_id", ownerId)
      .eq("technology_id", technology.id)
      .maybeSingle();
    if (selectionError || !selectedTechnology) {
      return "Ajoutez d’abord cette technologie officielle à votre espace.";
    }
  }

  if (values.collectionId) {
    const { data: collection, error: collectionError } = await supabase
      .from("collections")
      .select("id, owner_id, technology_id, deleted_at")
      .eq("id", values.collectionId)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (
      collectionError ||
      !collection ||
      collection.deleted_at ||
      collection.technology_id !== technology.id
    ) {
      return "La collection ne correspond pas à la technologie sélectionnée.";
    }
  }
  return null;
}

function normalizeTags(input: string) {
  const names = [...new Set(input.split(",").map((name) => name.trim()).filter(Boolean))];
  if (names.some((name) => name.length > 50)) {
    return { error: "Chaque tag doit contenir au maximum 50 caractères." as const };
  }
  const tags = names.map((name) => ({
    name,
    slug: name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
  }));
  const uniqueTags = [...new Map(tags.map((tag) => [tag.slug, tag])).values()];
  if (uniqueTags.some((tag) => !tag.slug)) {
    return { error: "Un tag doit contenir au moins une lettre ou un chiffre." as const };
  }
  return { tags: uniqueTags };
}

async function replaceMemoTags(
  supabase: Awaited<ReturnType<typeof getAuthenticatedMemoContext>>["supabase"],
  ownerId: string,
  memoId: string,
  names: string,
) {
  const normalized = normalizeTags(names);
  if ("error" in normalized) return normalized.error;

  const { data: currentLinks, error: linksError } = await supabase
    .from("memo_tags")
    .select("tag_id")
    .eq("memo_id", memoId)
    .eq("owner_id", ownerId);
  if (linksError) return "Impossible de charger les tags du mémo.";

  const tagIds: string[] = [];
  for (const tag of normalized.tags) {
    const { data: existing, error: lookupError } = await supabase
      .from("tags")
      .select("id")
      .eq("owner_id", ownerId)
      .eq("slug", tag.slug)
      .maybeSingle();
    if (lookupError) return "Impossible de vérifier les tags existants.";
    if (existing) {
      tagIds.push(existing.id);
      continue;
    }

    const { data, error } = await supabase
      .from("tags")
      .insert({ owner_id: ownerId, name: tag.name, slug: tag.slug })
      .select("id")
      .maybeSingle();
    if (error || !data) {
      if (error?.code === "23505") {
        const { data: concurrentTag, error: concurrentError } = await supabase
          .from("tags")
          .select("id")
          .eq("owner_id", ownerId)
          .eq("slug", tag.slug)
          .maybeSingle();
        if (concurrentError || !concurrentTag) return "Impossible d’enregistrer un des tags.";
        tagIds.push(concurrentTag.id);
      } else {
        return "Impossible d’enregistrer un des tags.";
      }
    } else {
      tagIds.push(data.id);
    }
  }

  if (tagIds.length) {
    const { error } = await supabase.from("memo_tags").upsert(
      tagIds.map((tagId) => ({ memo_id: memoId, tag_id: tagId, owner_id: ownerId })),
      { onConflict: "memo_id,tag_id", ignoreDuplicates: true },
    );
    if (error) return "Le mémo a été enregistré, mais les tags n’ont pas pu être liés.";
  }

  const keep = new Set(tagIds);
  const removeIds = currentLinks.map((link) => link.tag_id).filter((tagId) => !keep.has(tagId));
  if (removeIds.length) {
    const { error } = await supabase
      .from("memo_tags")
      .delete()
      .eq("memo_id", memoId)
      .eq("owner_id", ownerId)
      .in("tag_id", removeIds);
    if (error) return "Le mémo a été enregistré, mais certains anciens tags restent associés.";
  }
  return null;
}

export async function createMemoAction(
  _state: MemoFormState,
  formData: FormData,
): Promise<MemoFormState> {
  const parsed = parseForm(formData);
  if (!parsed.success) return { errors: getFieldErrors(parsed.error) };
  const { supabase, user } = await getAuthenticatedMemoContext();
  const values = parsed.data;
  const associationError = await validateAssociations(supabase, user.id, values);
  if (associationError) return { message: associationError };

  const { data: memo, error } = await supabase
    .from("memos")
    .insert({
      owner_id: user.id,
      title: values.title,
      description: values.description || null,
      memo_type: values.memoType,
      content: values.content,
      code_language: values.codeLanguage || null,
      technology_id: values.technologyId,
      collection_id: values.collectionId || null,
      visibility: values.visibility,
      published_at: values.visibility === "PUBLIC" ? new Date().toISOString() : null,
    })
    .select("id")
    .single();
  if (error || !memo) return { message: "Impossible de créer le mémo. Vérifiez vos associations et réessayez." };

  const tagError = await replaceMemoTags(supabase, user.id, memo.id, values.tags);
  revalidatePath("/memos");
  revalidatePath("/favoris");
  revalidatePath("/recents");
  revalidatePath("/dashboard");
  if (tagError) redirect(`/memos/${memo.id}?warning=tags`);
  redirect(`/memos/${memo.id}`);
}

export async function updateMemoAction(
  memoId: string,
  _state: MemoFormState,
  formData: FormData,
): Promise<MemoFormState> {
  const parsed = parseForm(formData);
  if (!parsed.success) return { errors: getFieldErrors(parsed.error) };
  const { supabase, user } = await getAuthenticatedMemoContext();
  const values = parsed.data;
  const associationError = await validateAssociations(supabase, user.id, values);
  if (associationError) return { message: associationError };

  const { data: memo, error } = await supabase
    .from("memos")
    .update({
      title: values.title,
      description: values.description || null,
      memo_type: values.memoType,
      content: values.content,
      code_language: values.codeLanguage || null,
      technology_id: values.technologyId,
      collection_id: values.collectionId || null,
      visibility: values.visibility,
      published_at: values.visibility === "PUBLIC" ? new Date().toISOString() : null,
    })
    .eq("id", memoId)
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error || !memo) return { message: "Impossible de modifier ce mémo." };

  const tagError = await replaceMemoTags(supabase, user.id, memo.id, values.tags);
  revalidatePath("/memos");
  revalidatePath("/favoris");
  revalidatePath("/recents");
  revalidatePath("/dashboard");
  revalidatePath(`/memos/${memo.id}`);
  if (tagError) return { message: tagError };
  redirect(`/memos/${memo.id}`);
}

export async function deleteMemoAction(formData: FormData) {
  const memoId = String(formData.get("memoId") ?? "");
  if (!z.uuid().safeParse(memoId).success) throw new Error("Identifiant de mémo invalide.");
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data, error } = await supabase
    .from("memos")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", memoId)
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Impossible de supprimer ce mémo.");

  revalidatePath("/memos");
  revalidatePath("/favoris");
  revalidatePath("/recents");
  revalidatePath("/dashboard");
  redirect("/memos");
}

export async function toggleFavoriteAction(formData: FormData) {
  const memoId = String(formData.get("memoId") ?? "");
  if (!z.uuid().safeParse(memoId).success) throw new Error("Identifiant de mémo invalide.");
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: existing, error: lookupError } = await supabase
    .from("favorites")
    .select("id")
    .eq("owner_id", user.id)
    .eq("memo_id", memoId)
    .maybeSingle();
  if (lookupError) throw new Error("Impossible de vérifier le favori.");

  if (existing) {
    const { error } = await supabase
      .from("favorites")
      .delete()
      .eq("owner_id", user.id)
      .eq("memo_id", memoId);
    if (error) throw new Error("Impossible de retirer le favori.");
  } else {
    const { data: memo, error: memoError } = await supabase
      .from("memos")
      .select("id")
      .eq("id", memoId)
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (memoError || !memo) throw new Error("Ce mémo n’est pas accessible.");
    const { error } = await supabase
      .from("favorites")
      .insert({ owner_id: user.id, memo_id: memo.id });
    if (error && error.code !== "23505") throw new Error("Impossible d’ajouter le favori.");
  }

  revalidatePath("/memos");
  revalidatePath("/favoris");
  revalidatePath(`/memos/${memoId}`);
  revalidatePath("/dashboard");
}

export async function recordMemoViewAction(formData: FormData) {
  const memoId = String(formData.get("memoId") ?? "");
  if (!z.uuid().safeParse(memoId).success) throw new Error("Identifiant de mémo invalide.");
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: memo, error: memoError } = await supabase
    .from("memos")
    .select("id")
    .eq("id", memoId)
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (memoError || !memo) throw new Error("Ce mémo n’est pas accessible.");

  const { error } = await supabase.rpc("record_memo_view", { p_memo_id: memo.id });
  if (error) throw new Error("Impossible d’enregistrer cette consultation récente.");
}

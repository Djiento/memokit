"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getAuthenticatedMemoContext } from "@/features/memos/server";
import type { OrganizationActionState } from "@/features/organization/types";
import {
  categorySchema,
  collectionSchema,
  slugify,
  technologySchema,
} from "@/features/organization/validation";

function commonFormValues(formData: FormData) {
  const field = (name: string) => formData.get(name) ?? "";
  return {
    id: field("id"),
    name: field("name"),
    description: field("description"),
    iconKey: field("iconKey"),
    position: field("position"),
  };
}

function firstIssue(error: { issues: { message: string }[] }) {
  return error.issues[0]?.message ?? "Vérifiez les champs.";
}

function slugError(error: { code?: string }) {
  return error.code === "23505"
    ? "Un élément portant ce nom existe déjà dans cette portée."
    : "Impossible d’enregistrer les modifications. Vérifiez les données puis réessayez.";
}

export async function saveCategoryAction(
  _state: OrganizationActionState,
  formData: FormData,
): Promise<OrganizationActionState> {
  const parsed = categorySchema.safeParse({
    ...commonFormValues(formData),
    color: formData.get("color") ?? "",
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, user } = await getAuthenticatedMemoContext();
  const slug = slugify(parsed.data.name);
  if (!slug) return { error: "Le nom doit contenir au moins une lettre ou un chiffre." };

  const values = {
    name: parsed.data.name,
    slug,
    description: parsed.data.description || null,
    icon_key: parsed.data.iconKey || null,
    color: parsed.data.color || null,
    position: parsed.data.position,
  };
  if (parsed.data.id) {
    const { data, error } = await supabase
      .from("categories")
      .update(values)
      .eq("id", parsed.data.id)
      .eq("owner_id", user.id)
      .eq("is_system", false)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();
    if (error) return { error: slugError(error) };
    if (!data) return { error: "Cette catégorie personnelle n’est pas accessible." };
  } else {
    const { error } = await supabase.from("categories").insert({
      ...values,
      owner_id: user.id,
      is_system: false,
    });
    if (error) return { error: slugError(error) };
  }

  revalidatePath("/categories");
  revalidatePath("/technologies");
  revalidatePath("/memos/nouveau");
  return { success: "Catégorie enregistrée." };
}

export async function deleteCategoryAction(
  _state: OrganizationActionState,
  formData: FormData,
): Promise<OrganizationActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Identifiant de catégorie invalide." };
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: technologies, error: lookupError } = await supabase
    .from("technologies")
    .select("id")
    .eq("category_id", id.data);
  if (lookupError) return { error: "Impossible de vérifier les technologies associées." };
  if (technologies.length) {
    return { error: "Déplacez ou archivez d’abord les technologies associées à cette catégorie." };
  }

  const { data, error } = await supabase
    .from("categories")
    .update({ is_active: false, deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("owner_id", user.id)
    .eq("is_system", false)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) return { error: "Impossible d’archiver cette catégorie." };
  if (!data) return { error: "Cette catégorie personnelle n’est pas accessible." };
  revalidatePath("/categories");
  revalidatePath("/technologies");
  revalidatePath("/memos/nouveau");
  return { success: "Catégorie archivée." };
}

async function validateCategoryScope(
  supabase: Awaited<ReturnType<typeof getAuthenticatedMemoContext>>["supabase"],
  ownerId: string,
  categoryId: string,
) {
  const { data, error } = await supabase
    .from("categories")
    .select("id, owner_id, is_system, is_active, deleted_at")
    .eq("id", categoryId)
    .maybeSingle();
  return !error && data && data.is_active && !data.deleted_at &&
    (data.owner_id === null) === data.is_system &&
    (data.owner_id === null || data.owner_id === ownerId)
    ? data
    : null;
}

export async function saveTechnologyAction(
  _state: OrganizationActionState,
  formData: FormData,
): Promise<OrganizationActionState> {
  const parsed = technologySchema.safeParse({
    ...commonFormValues(formData),
    color: formData.get("color") ?? "",
    categoryId: formData.get("categoryId") ?? "",
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, user } = await getAuthenticatedMemoContext();
  const category = await validateCategoryScope(supabase, user.id, parsed.data.categoryId);
  if (!category) return { error: "La catégorie sélectionnée n’est pas disponible." };
  const slug = slugify(parsed.data.name);
  if (!slug) return { error: "Le nom doit contenir au moins une lettre ou un chiffre." };

  const values = {
    category_id: category.id,
    name: parsed.data.name,
    slug,
    description: parsed.data.description || null,
    icon_key: parsed.data.iconKey || null,
    color: parsed.data.color || null,
    position: parsed.data.position,
  };
  if (parsed.data.id) {
    const { data, error } = await supabase
      .from("technologies")
      .update(values)
      .eq("id", parsed.data.id)
      .eq("owner_id", user.id)
      .eq("is_system", false)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();
    if (error) return { error: slugError(error) };
    if (!data) return { error: "Cette technologie personnelle n’est pas accessible." };
  } else {
    const { error } = await supabase.from("technologies").insert({
      ...values,
      owner_id: user.id,
      is_system: false,
    });
    if (error) return { error: slugError(error) };
  }
  revalidatePath("/technologies");
  revalidatePath("/categories");
  revalidatePath("/memos");
  revalidatePath("/memos/nouveau");
  return { success: "Technologie enregistrée." };
}

export async function toggleOfficialTechnologyAction(
  _state: OrganizationActionState,
  formData: FormData,
): Promise<OrganizationActionState> {
  const parsed = z.object({
    technologyId: z.uuid(),
    operation: z.enum(["add", "remove"]),
  }).safeParse({
    technologyId: formData.get("technologyId"),
    operation: formData.get("operation"),
  });
  if (!parsed.success) return { error: "Action ou technologie invalide." };

  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: technology, error: technologyError } = await supabase
    .from("technologies")
    .select("id, owner_id, is_system, is_active, deleted_at")
    .eq("id", parsed.data.technologyId)
    .maybeSingle();
  if (
    technologyError || !technology || technology.owner_id !== null ||
    !technology.is_system || !technology.is_active || technology.deleted_at
  ) {
    return { error: "Cette technologie officielle n’est pas disponible." };
  }

  if (parsed.data.operation === "add") {
    const { error } = await supabase.from("user_technologies").insert({
      owner_id: user.id,
      technology_id: technology.id,
    });
    if (error && error.code !== "23505") {
      return { error: "Impossible d’ajouter cette technologie à votre espace." };
    }
  } else {
    const [memosResult, collectionsResult] = await Promise.all([
      supabase
        .from("memos")
        .select("id")
        .eq("owner_id", user.id)
        .eq("technology_id", technology.id)
        .limit(1),
      supabase
        .from("collections")
        .select("id")
        .eq("owner_id", user.id)
        .eq("technology_id", technology.id)
        .is("deleted_at", null)
        .limit(1),
    ]);
    if (memosResult.error || collectionsResult.error) {
      return { error: "Impossible de vérifier les relations de cette technologie." };
    }
    if (memosResult.data.length || collectionsResult.data.length) {
      return {
        error: "Cette technologie est encore utilisée par des mémos ou collections. Elle doit rester dans votre espace.",
      };
    }
    const { error } = await supabase
      .from("user_technologies")
      .delete()
      .eq("owner_id", user.id)
      .eq("technology_id", technology.id);
    if (error) return { error: "Impossible de retirer cette technologie de votre espace." };
  }

  revalidatePath("/technologies");
  revalidatePath("/collections");
  revalidatePath("/memos");
  revalidatePath("/memos/nouveau");
  return {
    success: parsed.data.operation === "add"
      ? "Technologie ajoutée à votre espace."
      : "Technologie retirée de votre espace. Vos mémos existants sont conservés.",
  };
}

export async function deleteTechnologyAction(
  _state: OrganizationActionState,
  formData: FormData,
): Promise<OrganizationActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Identifiant de technologie invalide." };
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: technology, error: technologyError } = await supabase
    .from("technologies")
    .select("id")
    .eq("id", id.data)
    .eq("owner_id", user.id)
    .eq("is_system", false)
    .is("deleted_at", null)
    .maybeSingle();
  if (technologyError || !technology) return { error: "Cette technologie personnelle n’est pas accessible." };
  const [memosResult, collectionsResult] = await Promise.all([
    supabase.from("memos").select("id").eq("owner_id", user.id).eq("technology_id", id.data).limit(1),
    supabase.from("collections").select("id").eq("owner_id", user.id).eq("technology_id", id.data).is("deleted_at", null).limit(1),
  ]);
  if (memosResult.error || collectionsResult.error) {
    return { error: "Impossible de vérifier les relations de cette technologie." };
  }
  if (memosResult.data.length) return { error: "Cette technologie est encore utilisée par des mémos." };
  if (collectionsResult.data.length) return { error: "Supprimez ou déplacez d’abord les collections associées." };

  const { data, error } = await supabase
    .from("technologies")
    .update({ is_active: false, deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("owner_id", user.id)
    .eq("is_system", false)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) return { error: "Impossible d’archiver cette technologie." };
  if (!data) return { error: "Cette technologie personnelle n’est pas accessible." };
  revalidatePath("/technologies");
  revalidatePath("/categories");
  revalidatePath("/memos");
  revalidatePath("/memos/nouveau");
  return { success: "Technologie archivée." };
}

export async function saveCollectionAction(
  _state: OrganizationActionState,
  formData: FormData,
): Promise<OrganizationActionState> {
  const parsed = collectionSchema.safeParse({
    ...commonFormValues(formData),
    technologyId: formData.get("technologyId") ?? "",
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: technology, error: technologyError } = await supabase
    .from("technologies")
    .select("id, owner_id, is_system, is_active, deleted_at")
    .eq("id", parsed.data.technologyId)
    .maybeSingle();
  if (
    technologyError || !technology || !technology.is_active || technology.deleted_at ||
    (technology.owner_id === null) !== technology.is_system ||
    (technology.owner_id !== null && technology.owner_id !== user.id)
  ) {
    return { error: "La technologie sélectionnée n’est pas disponible." };
  }

  if (parsed.data.id) {
    const { data: existing, error: lookupError } = await supabase
      .from("collections")
      .select("id, technology_id")
      .eq("id", parsed.data.id)
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (lookupError || !existing) return { error: "Cette collection n’est pas accessible." };
    const slug = slugify(parsed.data.name);
    if (!slug) return { error: "Le nom doit contenir au moins une lettre ou un chiffre." };
    if (existing.technology_id !== technology.id) {
      const { data: memos, error: memoError } = await supabase
        .from("memos")
        .select("id")
        .eq("collection_id", existing.id)
        .limit(1);
      if (memoError) return { error: "Impossible de vérifier les mémos associés." };
      if (memos.length) {
        return { error: "Cette collection contient des mémos. Déplacez-les avant de changer de technologie." };
      }
    }

    const { data, error } = await supabase
      .from("collections")
      .update({
        technology_id: technology.id,
        name: parsed.data.name,
        slug,
        description: parsed.data.description || null,
        icon_key: parsed.data.iconKey || null,
        position: parsed.data.position,
      })
      .eq("id", existing.id)
      .eq("owner_id", user.id)
      .select("id")
      .maybeSingle();
    if (error) return { error: slugError(error) };
    if (!data) return { error: "Impossible d’enregistrer cette collection." };
  } else {
    const slug = slugify(parsed.data.name);
    if (!slug) return { error: "Le nom doit contenir au moins une lettre ou un chiffre." };
    const { error } = await supabase.from("collections").insert({
      owner_id: user.id,
      technology_id: technology.id,
      name: parsed.data.name,
      slug,
      description: parsed.data.description || null,
      icon_key: parsed.data.iconKey || null,
      position: parsed.data.position,
    });
    if (error) return { error: slugError(error) };
  }
  revalidatePath("/collections");
  revalidatePath("/memos");
  revalidatePath("/memos/nouveau");
  return { success: "Collection enregistrée." };
}

export async function deleteCollectionAction(
  _state: OrganizationActionState,
  formData: FormData,
): Promise<OrganizationActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Identifiant de collection invalide." };
  const { supabase } = await getAuthenticatedMemoContext();
  const { data, error } = await supabase.rpc("soft_delete_memo_collection", {
    p_collection_id: id.data,
  });
  if (error) return { error: "Impossible de supprimer cette collection. Réessayez." };
  if (!data) return { error: "Cette collection n’est pas accessible." };
  revalidatePath("/collections");
  revalidatePath("/memos");
  revalidatePath("/memos/nouveau");
  return { success: "Collection supprimée. Les mémos ont été conservés sans collection." };
}

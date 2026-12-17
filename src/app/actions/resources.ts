"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAuthenticatedMemoContext } from "@/features/memos/server";
import type { TablesUpdate } from "@/types/database.types";
import {
  libraryUpdateSchema,
  personalResourceSchema,
  readResourceUpdateForm,
  readResourceForm,
  resourceIdSchema,
  resourceUpdateSchema,
  slugifyResourceName,
  updatePersonalResourceSchema,
} from "@/features/resources/validation";

function resourceCreationReturnTo(formData: FormData) {
  const value = formData.get("returnTo");
  return value === "/bibliotheque" || value === "/plugins" || value === "/ma-bibliotheque"
    ? value
    : "/ma-bibliotheque";
}

function releasedAtTimestamp(value: string | undefined) {
  return value ? `${value}T00:00:00.000Z` : null;
}

async function assertOwnedPersonalResource(
  supabase: Awaited<ReturnType<typeof getAuthenticatedMemoContext>>["supabase"],
  ownerId: string,
  resourceId: string,
) {
  const { data: resource, error } = await supabase
    .from("developer_resources")
    .select("id")
    .eq("id", resourceId)
    .eq("owner_id", ownerId)
    .eq("is_system", false)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error("Impossible de vérifier la propriété de cette ressource.");
  if (!resource) throw new Error("Vous ne pouvez gérer que les nouveautés de vos ressources personnelles.");
}

function invalidateResourcePages(resourceId?: string | null) {
  revalidatePath("/bibliotheque");
  revalidatePath("/ma-bibliotheque");
  revalidatePath("/plugins");
  revalidatePath("/nouveautes");
  if (resourceId) revalidatePath(`/bibliotheque/${resourceId}`);
}

export async function addResourceToLibraryAction(formData: FormData) {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const parsedId = resourceIdSchema.safeParse(formData.get("resourceId"));
  if (!parsedId.success) throw new Error("La ressource sélectionnée est invalide.");

  const { data: resource, error: resourceError } = await supabase
    .from("developer_resources")
    .select("id, owner_id, is_active, is_system, deleted_at")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (resourceError) throw new Error("Impossible de vérifier cette ressource.");
  if (!resource || !resource.is_active || resource.deleted_at) {
    throw new Error("Cette ressource n’est plus disponible.");
  }
  if ((resource.owner_id === null) !== resource.is_system) {
    throw new Error("Cette ressource n’est pas valide.");
  }
  if (resource.owner_id !== null && resource.owner_id !== user.id) {
    throw new Error("Vous ne pouvez pas enregistrer la ressource personnelle d’un autre utilisateur.");
  }

  const { data: existing, error: existingError } = await supabase
    .from("user_resource_library")
    .select("id, deleted_at")
    .eq("user_id", user.id)
    .eq("resource_id", resource.id)
    .maybeSingle();
  if (existingError) throw new Error("Impossible de vérifier votre bibliothèque personnelle.");

  if (existing?.deleted_at) {
    const { error } = await supabase
      .from("user_resource_library")
      .update({ deleted_at: null })
      .eq("id", existing.id)
      .eq("user_id", user.id);
    if (error) throw new Error("Impossible de réenregistrer cette ressource.");
  } else if (!existing) {
    const { error } = await supabase
      .from("user_resource_library")
      .insert({ user_id: user.id, resource_id: resource.id });
    if (error && error.code !== "23505") throw new Error("Impossible d’ajouter cette ressource à votre bibliothèque.");
  }

  invalidateResourcePages(resource.id);
}

export async function removeResourceFromLibraryAction(formData: FormData) {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const parsedId = resourceIdSchema.safeParse(formData.get("resourceId"));
  if (!parsedId.success) throw new Error("La ressource sélectionnée est invalide.");
  const { data, error } = await supabase
    .from("user_resource_library")
    .update({ deleted_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("resource_id", parsedId.data)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw new Error("Impossible de retirer cette ressource de votre bibliothèque.");
  if (!data) throw new Error("Cette ressource n’est pas présente dans votre bibliothèque.");
  invalidateResourcePages(parsedId.data);
}

export async function updateResourceLibraryEntryAction(formData: FormData) {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const raw: Record<string, FormDataEntryValue | undefined> = {
    libraryId: formData.get("libraryId") ?? undefined,
  };
  for (const key of ["status", "notes", "rating", "lastTestedAt", "favorite", "trackUpdates"]) {
    if (formData.has(key)) raw[key] = formData.get(key) ?? undefined;
  }
  const parsed = libraryUpdateSchema.safeParse(raw);
  if (!parsed.success) throw new Error("Les informations personnelles de la ressource sont invalides.");

  const update: TablesUpdate<"user_resource_library"> = {};
  if (parsed.data.status) update.status = parsed.data.status;
  if (parsed.data.notes !== undefined) update.personal_notes = parsed.data.notes.trim() || null;
  if (parsed.data.rating !== undefined) update.personal_rating = parsed.data.rating ? Number(parsed.data.rating) : null;
  if (parsed.data.lastTestedAt !== undefined) {
    update.last_tested_at = parsed.data.lastTestedAt
      ? `${parsed.data.lastTestedAt}T00:00:00.000Z`
      : null;
  }
  if (parsed.data.favorite !== undefined) update.is_favorite = parsed.data.favorite === "true";
  if (parsed.data.trackUpdates !== undefined) update.track_updates = parsed.data.trackUpdates === "true";

  const { data, error } = await supabase
    .from("user_resource_library")
    .update(update)
    .eq("id", parsed.data.libraryId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("resource_id")
    .maybeSingle();
  if (error) throw new Error("Impossible d’enregistrer vos changements personnels.");
  if (!data) throw new Error("Cette ressource n’est pas présente dans votre bibliothèque.");
  invalidateResourcePages(data.resource_id);
}

export async function createPersonalResourceAction(formData: FormData): Promise<never> {
  const { supabase } = await getAuthenticatedMemoContext();
  const returnTo = resourceCreationReturnTo(formData);
  const parsed = personalResourceSchema.safeParse(readResourceForm(formData));
  if (!parsed.success) redirect(`${returnTo}?error=validation`);
  const values = parsed.data;
  const resourceId = randomUUID();
  const slugBase = slugifyResourceName(values.name) || "ressource";
  const args = {
    p_name: values.name,
    p_slug: `${slugBase.slice(0, 120)}-${resourceId.slice(0, 8)}`,
    p_resource_type: values.resourceType,
    p_publisher: values.publisher,
    p_description: values.description,
    p_website_url: values.websiteUrl,
    p_documentation_url: values.documentationUrl,
    p_repository_url: values.repositoryUrl,
    p_marketplace_url: values.marketplaceUrl,
    p_package_name: values.packageName,
    p_external_identifier: values.externalIdentifier,
    p_latest_version: values.latestVersion,
    p_category_id: values.categoryId,
  };
  const result = values.iconKey
    ? await supabase.rpc("create_personal_developer_resource_with_icon", {
        ...args,
        p_icon_key: values.iconKey,
      })
    : await supabase.rpc("create_personal_developer_resource", args);
  const { data, error } = result;
  if (error) throw new Error("Impossible de créer cette ressource personnelle. Vérifiez les champs et réessayez.");
  if (!data) throw new Error("La ressource personnelle n’a pas été créée.");
  invalidateResourcePages(data);
  redirect(`/bibliotheque/${data}?created=1`);
}

export async function updatePersonalResourceAction(formData: FormData) {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const parsedId = resourceIdSchema.safeParse(formData.get("resourceId"));
  const parsed = updatePersonalResourceSchema.safeParse(readResourceForm(formData));
  if (!parsedId.success || !parsed.success) throw new Error("Les informations de la ressource personnelle sont invalides.");

  const { data: resource, error: resourceError } = await supabase
    .from("developer_resources")
    .select("id, owner_id, is_system, icon_key")
    .eq("id", parsedId.data)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (resourceError) throw new Error("Impossible de vérifier la propriété de cette ressource.");
  if (!resource || resource.is_system) throw new Error("Vous ne pouvez modifier que vos ressources personnelles.");

  const values = parsed.data;
  const slugBase = slugifyResourceName(values.name) || "ressource";
  const args = {
    p_resource_id: resource.id,
    p_name: values.name,
    p_slug: `${slugBase.slice(0, 120)}-${resource.id.slice(0, 8)}`,
    p_resource_type: values.resourceType,
    p_publisher: values.publisher,
    p_description: values.description,
    p_website_url: values.websiteUrl,
    p_documentation_url: values.documentationUrl,
    p_repository_url: values.repositoryUrl,
    p_marketplace_url: values.marketplaceUrl,
    p_package_name: values.packageName,
    p_external_identifier: values.externalIdentifier,
    p_latest_version: values.latestVersion,
    p_category_id: values.categoryId,
  };
  const result = values.iconKey !== resource.icon_key
    ? await supabase.rpc("update_personal_developer_resource_with_icon", {
        ...args,
        p_icon_key: values.iconKey,
      })
    : await supabase.rpc("update_personal_developer_resource", args);
  const { data, error } = result;
  if (error || !data) throw new Error("Impossible de modifier cette ressource personnelle.");
  invalidateResourcePages(resource.id);
  redirect(`/bibliotheque/${resource.id}?updated=1`);
}

export async function deletePersonalResourceAction(formData: FormData): Promise<never> {
  const { supabase } = await getAuthenticatedMemoContext();
  const parsedId = resourceIdSchema.safeParse(formData.get("resourceId"));
  if (!parsedId.success) throw new Error("La ressource sélectionnée est invalide.");
  const { data, error } = await supabase.rpc("soft_delete_personal_developer_resource", {
    p_resource_id: parsedId.data,
  });
  if (error || !data) throw new Error("Impossible de supprimer cette ressource personnelle.");
  invalidateResourcePages(parsedId.data);
  redirect("/ma-bibliotheque?deleted=1");
}

export async function markResourceUpdateSeenAction(formData: FormData) {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const parsedId = resourceIdSchema.safeParse(formData.get("updateId"));
  if (!parsedId.success) throw new Error("La nouveauté sélectionnée est invalide.");

  const { data: unreadUpdate, error: unreadError } = await supabase
    .from("user_unread_resource_updates")
    .select("update_id, resource_id")
    .eq("user_id", user.id)
    .eq("update_id", parsedId.data)
    .maybeSingle();
  if (unreadError) throw new Error("Impossible de vérifier cette nouveauté.");
  if (!unreadUpdate) return;

  const { error } = await supabase
    .from("user_seen_resource_updates")
    .insert({ user_id: user.id, update_id: parsedId.data });
  if (error && error.code !== "23505") throw new Error("Impossible de marquer cette nouveauté comme consultée.");
  invalidateResourcePages(unreadUpdate.resource_id);
}

export async function createPersonalResourceUpdateAction(formData: FormData): Promise<never> {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const parsedResourceId = resourceIdSchema.safeParse(formData.get("resourceId"));
  const parsedUpdate = resourceUpdateSchema.safeParse(readResourceUpdateForm(formData));
  if (!parsedResourceId.success || !parsedUpdate.success) {
    throw new Error("Les informations de cette nouveauté sont invalides.");
  }
  await assertOwnedPersonalResource(supabase, user.id, parsedResourceId.data);
  const { data, error } = await supabase
    .from("resource_updates")
    .insert({
      resource_id: parsedResourceId.data,
      title: parsedUpdate.data.title,
      description: parsedUpdate.data.description,
      version: parsedUpdate.data.version,
      external_id: parsedUpdate.data.externalId,
      release_url: parsedUpdate.data.releaseUrl,
      source: "personal",
      released_at: releasedAtTimestamp(parsedUpdate.data.releasedAt),
    })
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Impossible d’ajouter cette nouveauté personnelle.");
  invalidateResourcePages(parsedResourceId.data);
  redirect(`/bibliotheque/${parsedResourceId.data}?update=created`);
}

export async function updatePersonalResourceUpdateAction(formData: FormData): Promise<never> {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const parsedUpdateId = resourceIdSchema.safeParse(formData.get("updateId"));
  const parsedValues = resourceUpdateSchema.safeParse(readResourceUpdateForm(formData));
  if (!parsedUpdateId.success || !parsedValues.success) {
    throw new Error("Les informations de cette nouveauté sont invalides.");
  }
  const { data: current, error: currentError } = await supabase
    .from("resource_updates")
    .select("id, resource_id")
    .eq("id", parsedUpdateId.data)
    .maybeSingle();
  if (currentError) throw new Error("Impossible de vérifier cette nouveauté.");
  if (!current) throw new Error("Cette nouveauté n’est plus disponible.");
  await assertOwnedPersonalResource(supabase, user.id, current.resource_id);
  const { data, error } = await supabase
    .from("resource_updates")
    .update({
      title: parsedValues.data.title,
      description: parsedValues.data.description,
      version: parsedValues.data.version,
      external_id: parsedValues.data.externalId,
      release_url: parsedValues.data.releaseUrl,
      released_at: releasedAtTimestamp(parsedValues.data.releasedAt),
    })
    .eq("id", current.id)
    .eq("resource_id", current.resource_id)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Impossible de modifier cette nouveauté personnelle.");
  invalidateResourcePages(current.resource_id);
  redirect(`/bibliotheque/${current.resource_id}?update=updated`);
}

export async function deletePersonalResourceUpdateAction(formData: FormData): Promise<never> {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const parsedUpdateId = resourceIdSchema.safeParse(formData.get("updateId"));
  if (!parsedUpdateId.success) throw new Error("La nouveauté sélectionnée est invalide.");
  const { data: current, error: currentError } = await supabase
    .from("resource_updates")
    .select("id, resource_id")
    .eq("id", parsedUpdateId.data)
    .maybeSingle();
  if (currentError) throw new Error("Impossible de vérifier cette nouveauté.");
  if (!current) throw new Error("Cette nouveauté n’est plus disponible.");
  await assertOwnedPersonalResource(supabase, user.id, current.resource_id);
  const { data, error } = await supabase
    .from("resource_updates")
    .delete()
    .eq("id", current.id)
    .eq("resource_id", current.resource_id)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Impossible de supprimer cette nouveauté personnelle.");
  invalidateResourcePages(current.resource_id);
  redirect(`/bibliotheque/${current.resource_id}?update=deleted`);
}

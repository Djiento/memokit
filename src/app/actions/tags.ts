"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getAuthenticatedMemoContext } from "@/features/memos/server";
import { slugifyTag, tagSchema } from "@/features/tags/validation";
import type { OrganizationActionState } from "@/features/organization/types";

export async function saveTagAction(
  _state: OrganizationActionState,
  formData: FormData,
): Promise<OrganizationActionState> {
  const parsed = tagSchema.safeParse({
    id: formData.get("id") ?? "",
    name: formData.get("name") ?? "",
    color: formData.get("color") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Vérifiez les champs." };
  const slug = slugifyTag(parsed.data.name);
  if (!slug) return { error: "Le nom doit contenir au moins une lettre ou un chiffre." };

  const { supabase, user } = await getAuthenticatedMemoContext();
  const values = {
    name: parsed.data.name,
    slug,
    color: parsed.data.color || null,
  };
  if (parsed.data.id) {
    const { data, error } = await supabase
      .from("tags")
      .update(values)
      .eq("id", parsed.data.id)
      .eq("owner_id", user.id)
      .select("id")
      .maybeSingle();
    if (error?.code === "23505") return { error: "Un tag au nom similaire existe déjà." };
    if (error) return { error: "Impossible de modifier ce tag." };
    if (!data) return { error: "Ce tag personnel n’est pas accessible." };
  } else {
    const { error } = await supabase.from("tags").insert({ ...values, owner_id: user.id });
    if (error?.code === "23505") return { error: "Un tag au nom similaire existe déjà." };
    if (error) return { error: "Impossible de créer ce tag." };
  }

  revalidatePath("/tags");
  revalidatePath("/memos");
  revalidatePath("/favoris");
  revalidatePath("/recents");
  revalidatePath("/dashboard");
  return { success: "Tag enregistré." };
}

export async function deleteTagAction(
  _state: OrganizationActionState,
  formData: FormData,
): Promise<OrganizationActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Identifiant de tag invalide." };
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data, error } = await supabase
    .from("tags")
    .delete()
    .eq("id", id.data)
    .eq("owner_id", user.id)
    .select("id")
    .maybeSingle();
  if (error) return { error: "Impossible de supprimer ce tag." };
  if (!data) return { error: "Ce tag personnel n’est pas accessible." };

  revalidatePath("/tags");
  revalidatePath("/memos");
  revalidatePath("/favoris");
  revalidatePath("/recents");
  revalidatePath("/dashboard");
  return { success: "Tag supprimé. Les mémos sont conservés." };
}

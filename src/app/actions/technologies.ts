"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuthenticatedMemoContext } from "@/features/memos/server";

const technologySchema = z.object({
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(100),
  categoryId: z.string().uuid("Sélectionnez une catégorie."),
});

export async function createTechnologyAction(
  _state: { message?: string },
  formData: FormData,
): Promise<{ message?: string }> {
  const parsed = technologySchema.safeParse({
    name: formData.get("name"),
    categoryId: formData.get("categoryId"),
  });
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? "Vérifiez les champs." };

  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id, owner_id, is_system, is_active, deleted_at")
    .eq("id", parsed.data.categoryId)
    .maybeSingle();
  if (
    categoryError ||
    !category ||
    !category.is_active ||
    category.deleted_at ||
    (category.owner_id === null) !== category.is_system ||
    (category.owner_id !== null && category.owner_id !== user.id)
  ) {
    return { message: "La catégorie sélectionnée n’est pas disponible." };
  }

  const slug = parsed.data.name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug) return { message: "Le nom doit contenir au moins une lettre ou un chiffre." };

  const { error } = await supabase.from("technologies").insert({
    owner_id: user.id,
    category_id: category.id,
    name: parsed.data.name,
    slug,
    is_system: false,
  });
  if (error) {
    return {
      message: error.code === "23505"
        ? "Vous avez déjà une technologie avec ce nom dans cette portée."
        : "Impossible de créer la technologie. Vérifiez la catégorie puis réessayez.",
    };
  }

  revalidatePath("/technologies");
  revalidatePath("/memos/nouveau");
  redirect("/technologies?created=1");
}

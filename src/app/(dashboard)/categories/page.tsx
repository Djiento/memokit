import { CategoryManager } from "@/features/categories/category-manager";
import { getAuthenticatedMemoContext } from "@/features/memos/server";

export default async function CategoriesPage() {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const [categoriesResult, technologiesResult, memosResult] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, slug, description, icon_key, color, owner_id, is_system, position")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("position")
      .order("name"),
    supabase
      .from("technologies")
      .select("id, category_id")
      .eq("is_active", true)
      .is("deleted_at", null),
    supabase
      .from("memos")
      .select("technology_id")
      .eq("owner_id", user.id)
      .is("deleted_at", null),
  ]);
  if (categoriesResult.error || technologiesResult.error || memosResult.error) {
    throw new Error("Impossible de charger les catégories et leurs statistiques.");
  }

  const technologyCategories = new Map(
    technologiesResult.data.map((technology) => [technology.id, technology.category_id]),
  );
  const stats: Record<string, { technologies: number; memos: number }> = {};
  for (const category of categoriesResult.data) stats[category.id] = { technologies: 0, memos: 0 };
  for (const technology of technologiesResult.data) {
    if (stats[technology.category_id]) stats[technology.category_id].technologies += 1;
  }
  for (const memo of memosResult.data) {
    const categoryId = technologyCategories.get(memo.technology_id);
    if (categoryId && stats[categoryId]) stats[categoryId].memos += 1;
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ORGANISATION</div>
          <h1>Catégories</h1>
          <p>Parcourez le catalogue officiel et gérez vos catégories personnelles.</p>
        </div>
      </div>
      <CategoryManager categories={categoriesResult.data} stats={stats} />
    </div>
  );
}

import { TechnologyManager } from "@/features/technologies/technology-manager";
import { getAuthenticatedMemoContext } from "@/features/memos/server";
import type { CategoryRecord } from "@/features/categories/category-manager";

export default async function TechnologiesPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user } = await getAuthenticatedMemoContext();
  const [categoriesResult, technologiesResult, memosResult, workspaceResult] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, slug, description, icon_key, color, owner_id, is_system, position")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("position")
      .order("name"),
    supabase
      .from("technologies")
      .select("id, name, slug, description, icon_key, color, category_id, owner_id, is_system, position")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("position")
      .order("name"),
    supabase
      .from("memos")
      .select("technology_id")
      .eq("owner_id", user.id)
      .is("deleted_at", null),
    supabase
      .from("user_technologies")
      .select("technology_id")
      .eq("owner_id", user.id),
  ]);
  if (categoriesResult.error || technologiesResult.error || memosResult.error || workspaceResult.error) {
    throw new Error("Impossible de charger le catalogue des technologies.");
  }

  const memoCounts: Record<string, number> = {};
  for (const memo of memosResult.data) {
    memoCounts[memo.technology_id] = (memoCounts[memo.technology_id] ?? 0) + 1;
  }
  const categories = categoriesResult.data as CategoryRecord[];

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ORGANISATION</div>
          <h1>Technologies</h1>
          <p>Utilisez les entrées officielles ou créez et personnalisez vos propres technologies.</p>
        </div>
      </div>
      {params.created === "1" && <div className="memo-form-alert memo-success" role="status">Technologie ajoutée.</div>}
      <TechnologyManager
        categories={categories}
        technologies={technologiesResult.data}
        memoCounts={memoCounts}
        workspaceTechnologyIds={workspaceResult.data.map((item) => item.technology_id)}
      />
    </div>
  );
}

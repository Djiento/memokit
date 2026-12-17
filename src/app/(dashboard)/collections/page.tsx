import { CollectionManager } from "@/features/collections/collection-manager";
import { getAuthenticatedMemoContext } from "@/features/memos/server";

export default async function CollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ technology?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user } = await getAuthenticatedMemoContext();
  const [collectionsResult, technologiesResult, memosResult, workspaceResult] = await Promise.all([
    supabase
      .from("collections")
      .select("id, name, slug, description, icon_key, position, technology_id")
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .order("position")
      .order("name"),
    supabase
      .from("technologies")
      .select("id, name, category_id, owner_id")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("name"),
    supabase
      .from("memos")
      .select("id, collection_id")
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .not("collection_id", "is", null),
    supabase
      .from("user_technologies")
      .select("technology_id")
      .eq("owner_id", user.id),
  ]);
  if (
    collectionsResult.error ||
    technologiesResult.error ||
    memosResult.error ||
    workspaceResult.error
  ) {
    throw new Error("Impossible de charger les collections.");
  }

  const workspaceTechnologyIds = new Set(workspaceResult.data.map((item) => item.technology_id));
  const availableTechnologies = technologiesResult.data.filter(
    (technology) => technology.owner_id === user.id || workspaceTechnologyIds.has(technology.id),
  );
  const memoCounts: Record<string, number> = {};
  for (const memo of memosResult.data) {
    if (memo.collection_id) memoCounts[memo.collection_id] = (memoCounts[memo.collection_id] ?? 0) + 1;
  }
  const initialTechnologyId = params.technology &&
    availableTechnologies.some((technology) => technology.id === params.technology)
    ? params.technology
    : "";

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ORGANISATION</div>
          <h1>Collections</h1>
          <p>Regroupez facultativement les mémos d’une même technologie.</p>
        </div>
      </div>
      <CollectionManager
        collections={collectionsResult.data}
        technologies={availableTechnologies}
        memoCounts={memoCounts}
        initialTechnologyId={initialTechnologyId}
      />
    </div>
  );
}

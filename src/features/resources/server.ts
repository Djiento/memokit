import { getEffectivePage } from "@/features/memos/pagination-utils";
import type { getAuthenticatedMemoContext } from "@/features/memos/server";
import type { ResourceFilters, ResourceSearchRow } from "@/features/resources/types";

const RESOURCE_PAGE_SIZE = 12;

type ResourceSupabase = Awaited<ReturnType<typeof getAuthenticatedMemoContext>>["supabase"];

export async function getResourceCategories(supabase: ResourceSupabase) {
  const { data, error } = await supabase
    .from("developer_resource_categories")
    .select("id, name, owner_id")
    .order("position")
    .order("name");
  if (error) throw new Error("Impossible de charger les catégories de ressources.");
  return data;
}

export async function getResourcePage(
  supabase: ResourceSupabase,
  filters: ResourceFilters,
  options: {
    scope: "official" | "personal" | "all" | "saved";
    allowedTypes?: ResourceSearchRow["resource_type"][];
  },
) {
  const pageSize = RESOURCE_PAGE_SIZE;
  const types = options.allowedTypes
    ? filters.type
      ? [filters.type]
      : options.allowedTypes
    : filters.type
      ? [filters.type]
      : null;
  const args = {
    p_query: filters.q || null,
    p_publisher: filters.publisher || null,
    p_types: types,
    p_category_id: filters.category ?? null,
    p_scope: options.scope,
    p_status: filters.status ?? null,
    p_personal_only: filters.source === "all" ? null : filters.source === "personal",
    p_favorites_only: filters.favoritesOnly,
    p_track_updates: filters.tracking === "all" ? null : filters.tracking === "followed",
    p_sort: filters.sort,
  };
  const requestedPage = filters.page;
  const readPage = (page: number) => {
    let query = supabase.rpc("search_developer_resources", args, { count: "exact" });
    const sortColumn = filters.sort === "name" ? "name" : filters.sort === "recent" ? "created_at" : "updated_at";
    query = query.order(sortColumn, { ascending: filters.sort === "name" });
    query = query.order("id", { ascending: true });
    return query.range((page - 1) * pageSize, page * pageSize - 1);
  };

  let result = await readPage(requestedPage);
  if (result.error) throw new Error("Impossible de charger la bibliothèque technologique.");
  const count = result.count ?? 0;
  const page = getEffectivePage(requestedPage, count, pageSize);
  if (page !== requestedPage) {
    result = await readPage(page);
    if (result.error) throw new Error("Impossible de charger la bibliothèque technologique.");
  }
  return {
    rows: (result.data ?? []) as ResourceSearchRow[],
    count,
    page,
    pageSize,
  };
}

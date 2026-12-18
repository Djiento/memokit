import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { isRetryableSupabaseAuthError } from "@/lib/supabase/auth-errors";
import { getEffectivePage } from "@/features/memos/pagination-utils";
import type { Memo, MemoCard, MemoFilters, MemoOptions } from "@/features/memos/types";

export { parseMemoFilters } from "@/features/memos/filters";

export async function getAuthenticatedMemoContext() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (isRetryableSupabaseAuthError(error)) {
    throw new Error("La session MemoKit est temporairement inaccessible. Vos données locales restent disponibles hors ligne.");
  }
  if (error || !data.user?.email_confirmed_at) redirect("/connexion");
  return { supabase, user: data.user };
}

export async function getMemoOptions(ownerId: string): Promise<MemoOptions> {
  const { supabase } = await getAuthenticatedMemoContext();
  const [categoriesResult, selectedTechnologiesResult, personalTechnologiesResult, collectionsResult, tagsResult] =
    await Promise.all([
      supabase
        .from("categories")
        .select("id, name, owner_id")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("position"),
      supabase
        .from("user_technologies")
        .select("technology_id")
        .eq("owner_id", ownerId),
      supabase
        .from("technologies")
        .select("id, name, category_id, owner_id")
        .eq("owner_id", ownerId)
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("position"),
      supabase
        .from("collections")
        .select("id, name, technology_id")
        .eq("owner_id", ownerId)
        .is("deleted_at", null)
        .order("position"),
      supabase.from("tags").select("id, name, slug, color").eq("owner_id", ownerId).order("name"),
    ]);

  if (categoriesResult.error) throw new Error("Impossible de charger les catégories.");
  if (selectedTechnologiesResult.error) throw new Error("Impossible de charger les technologies de votre espace.");
  if (personalTechnologiesResult.error) throw new Error("Impossible de charger vos technologies personnelles.");
  if (collectionsResult.error) throw new Error("Impossible de charger les collections.");
  if (tagsResult.error) throw new Error("Impossible de charger les tags.");

  const officialTechnologyIds = selectedTechnologiesResult.data.map((item) => item.technology_id);
  const officialTechnologiesResult = officialTechnologyIds.length
    ? await supabase
        .from("technologies")
        .select("id, name, category_id, owner_id")
        .in("id", officialTechnologyIds)
        .eq("is_active", true)
        .is("deleted_at", null)
    : { data: [], error: null };
  if (officialTechnologiesResult.error) throw new Error("Impossible de charger le catalogue de votre espace.");

  return {
    categories: categoriesResult.data,
    technologies: [...personalTechnologiesResult.data, ...officialTechnologiesResult.data]
      .sort((first, second) => first.name.localeCompare(second.name, "fr")),
    collections: collectionsResult.data,
    tags: tagsResult.data,
  };
}

type MemoSupabase = Awaited<ReturnType<typeof getAuthenticatedMemoContext>>["supabase"];

async function hydrateMemoCards(memos: Memo[], ownerId: string, supabase: MemoSupabase) {
  if (memos.length === 0) return [] as MemoCard[];

  const technologyIds = [...new Set(memos.map((memo) => memo.technology_id))];
  const memoIdList = memos.map((memo) => memo.id);
  const [technologiesResult, tagsResult, favoritesResult] = await Promise.all([
    supabase
      .from("technologies")
      .select("id, name, category_id, owner_id")
      .in("id", technologyIds),
    supabase.from("memo_tags").select("memo_id, tag_id").in("memo_id", memoIdList),
    supabase
      .from("favorites")
      .select("memo_id")
      .eq("owner_id", ownerId)
      .in("memo_id", memoIdList),
  ]);
  if (technologiesResult.error || tagsResult.error || favoritesResult.error) {
    throw new Error("Impossible de charger les relations des mémos.");
  }

  const technologyMap = new Map(technologiesResult.data.map((item) => [item.id, item]));
  const categoryIds = [...new Set(technologiesResult.data.map((item) => item.category_id))];
  const tagIds = [...new Set(tagsResult.data.map((item) => item.tag_id))];
  const [categoriesResult, tagsLookup] = await Promise.all([
    supabase.from("categories").select("id, name, owner_id").in("id", categoryIds),
    tagIds.length
      ? supabase.from("tags").select("id, name, slug, color").in("id", tagIds).eq("owner_id", ownerId)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (categoriesResult.error || tagsLookup.error) {
    throw new Error("Impossible de charger les catégories ou tags des mémos.");
  }

  const categoryMap = new Map(categoriesResult.data.map((item) => [item.id, item]));
  const tagMap = new Map(tagsLookup.data.map((item) => [item.id, item]));
  const collectionIds = [...new Set(memos.flatMap((memo) => memo.collection_id ? [memo.collection_id] : []))];
  const collections = collectionIds.length
    ? await supabase
        .from("collections")
        .select("id, name, technology_id")
        .eq("owner_id", ownerId)
        .in("id", collectionIds)
    : null;
  if (collections?.error) throw new Error("Impossible de charger les collections des mémos.");

  const collectionMap = new Map((collections?.data ?? []).map((item) => [item.id, item]));
  const tagsByMemo = new Map<string, NonNullable<MemoCard["tags"]>>();
  for (const link of tagsResult.data) {
    const tag = tagMap.get(link.tag_id);
    if (tag) tagsByMemo.set(link.memo_id, [...(tagsByMemo.get(link.memo_id) ?? []), tag]);
  }
  const favoriteIds = new Set(favoritesResult.data.map((item) => item.memo_id));

  return memos.map((memo) => {
    const technology = technologyMap.get(memo.technology_id) ?? null;
    return {
      ...memo,
      technology,
      category: technology ? categoryMap.get(technology.category_id) ?? null : null,
      collection: memo.collection_id ? collectionMap.get(memo.collection_id) ?? null : null,
      tags: tagsByMemo.get(memo.id) ?? [],
      isFavorite: favoriteIds.has(memo.id),
    };
  });
}

function memoSearchArgs(filters: MemoFilters, favoritesOnly: boolean) {
  return {
    p_query: filters.q?.trim() || null,
    p_type: filters.type ?? null,
    p_category_id: filters.category ?? null,
    p_technology_id: filters.technology ?? null,
    p_collection_id: filters.collection ?? null,
    p_visibility: filters.visibility ?? null,
    p_tag_ids: filters.tags,
    p_favorites_only: favoritesOnly || filters.favoritesOnly,
    p_created_from: filters.createdFrom ?? null,
    p_created_to: filters.createdTo ?? null,
    p_updated_from: filters.updatedFrom ?? null,
    p_updated_to: filters.updatedTo ?? null,
    p_sort: filters.sort ?? "updated",
    p_direction: filters.direction ?? "desc",
  };
}

export async function getMemoCards(
  ownerId: string,
  filters: MemoFilters,
  options: { favoritesOnly?: boolean; pageSize?: number } = {},
) {
  const { supabase, user } = await getAuthenticatedMemoContext();
  if (user.id !== ownerId) throw new Error("Impossible de charger les mémos de ce compte.");
  const pageSize = options.pageSize ?? 20;
  const args = memoSearchArgs(filters, options.favoritesOnly ?? false);
  const requestedPage = filters.page ?? 1;
  const readPage = (page: number) =>
    supabase.rpc("search_user_memos", args, { count: "exact" })
      .range((page - 1) * pageSize, page * pageSize - 1);

  let result = await readPage(requestedPage);
  if (result.error) throw new Error("Impossible de charger les mémos.");
  const count = result.count ?? 0;
  const page = getEffectivePage(requestedPage, count, pageSize);
  if (page !== requestedPage) {
    result = await readPage(page);
    if (result.error) throw new Error("Impossible de charger les mémos.");
  }
  const cards = await hydrateMemoCards(result.data ?? [], ownerId, supabase);
  return { cards, count, pageSize, page };
}

export async function getRecentMemoCards(
  ownerId: string,
  filters: MemoFilters,
  pageSize = 20,
) {
  const { supabase, user } = await getAuthenticatedMemoContext();
  if (user.id !== ownerId) throw new Error("Impossible de charger l’historique de ce compte.");
  const args = {
    p_query: filters.q?.trim() || null,
    p_type: filters.type ?? null,
    p_category_id: filters.category ?? null,
    p_technology_id: filters.technology ?? null,
  };
  const requestedPage = filters.page ?? 1;
  const readPage = (page: number) =>
    supabase.rpc("search_recent_memos", args, { count: "exact" })
      .range((page - 1) * pageSize, page * pageSize - 1);

  let result = await readPage(requestedPage);
  if (result.error) throw new Error("Impossible de charger les mémos récemment consultés.");
  const count = result.count ?? 0;
  const page = getEffectivePage(requestedPage, count, pageSize);
  if (page !== requestedPage) {
    result = await readPage(page);
    if (result.error) throw new Error("Impossible de charger les mémos récemment consultés.");
  }

  const recentRows = result.data ?? [];
  const memoIds = recentRows.map((row) => row.memo_id);
  const memosResult = memoIds.length
    ? await supabase
        .from("memos")
        .select("*")
        .eq("owner_id", ownerId)
        .is("deleted_at", null)
        .in("id", memoIds)
    : { data: [], error: null };
  if (memosResult.error) throw new Error("Impossible de charger les mémos récemment consultés.");

  const memoMap = new Map((memosResult.data ?? []).map((memo) => [memo.id, memo]));
  const orderedMemos = memoIds.flatMap((memoId) => {
    const memo = memoMap.get(memoId);
    return memo ? [memo] : [];
  });
  const cards = await hydrateMemoCards(orderedMemos, ownerId, supabase);
  const viewedAt = new Map(recentRows.map((row) => [row.memo_id, row.last_viewed_at]));
  return {
    cards: cards.map((card) => ({ ...card, last_viewed_at: viewedAt.get(card.id) ?? "" })),
    count,
    pageSize,
    page,
  };
}

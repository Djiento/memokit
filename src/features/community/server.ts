import { createClient } from "@/lib/supabase/server";
import type { MemoType } from "@/features/memos/types";
import type { CommunityComment, CommunityMemo, CommunityProfile, PublicMemoDetail } from "./types";

export async function getCommunityMemoContext() {
  const supabase = await createClient();
  return supabase;
}

export async function searchCommunityMemos(input: {
  q?: string;
  type?: MemoType;
  category?: string;
  technology?: string;
  tag?: string;
  author?: string;
  sort?: "recent" | "popular" | "updated";
  page?: number;
}) {
  const supabase = await getCommunityMemoContext();
  const pageSize = 20;
  const page = Math.max(1, input.page ?? 1);
  const { data, error } = await supabase.rpc("community_search_memos", {
    p_query: input.q?.trim() || null,
    p_type: input.type ?? null,
    p_category_id: input.category || null,
    p_technology_id: input.technology || null,
    p_tag: input.tag?.trim() || null,
    p_author: input.author?.trim() || null,
    p_sort: input.sort ?? "recent",
    p_page: page,
    p_page_size: pageSize,
  });
  if (error) throw new Error("Impossible de charger les mémos communautaires.");
  const memos = Array.isArray(data) ? data as CommunityMemo[] : [];
  return {
    memos,
    count: memos[0]?.total_count ?? 0,
    page,
    pageSize,
  };
}

export async function getPublicMemo(memoId: string) {
  const supabase = await getCommunityMemoContext();
  const { data, error } = await supabase.rpc("community_get_public_memo", { p_memo_id: memoId });
  if (error) throw new Error("Impossible de charger ce mémo public.");
  return typeof data === "object" && data !== null ? data as PublicMemoDetail : null;
}

export async function getUnlistedMemo(memoId: string, token: string) {
  const supabase = await getCommunityMemoContext();
  const { data, error } = await supabase.rpc("community_get_unlisted_memo", { p_memo_id: memoId, p_token: token });
  if (error) throw new Error("Impossible de vérifier ce lien de partage.");
  return typeof data === "object" && data !== null ? data as PublicMemoDetail : null;
}

export async function getCommunityComments(memoId: string) {
  const supabase = await getCommunityMemoContext();
  const { data, error } = await supabase.rpc("community_get_comments", { p_memo_id: memoId, p_limit: 100, p_offset: 0 });
  if (error) throw new Error("Impossible de charger les commentaires.");
  return Array.isArray(data) ? data as CommunityComment[] : [];
}

export async function getPublicProfile(username: string) {
  const supabase = await getCommunityMemoContext();
  const { data, error } = await supabase.rpc("community_get_profile", { p_username: username });
  if (error) throw new Error("Impossible de charger ce profil.");
  return typeof data === "object" && data !== null ? data as CommunityProfile : null;
}

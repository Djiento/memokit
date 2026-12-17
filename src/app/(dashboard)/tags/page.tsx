import Link from "next/link";
import { Search } from "lucide-react";

import { Pagination } from "@/features/memos/pagination";
import { getEffectivePage } from "@/features/memos/pagination-utils";
import { getAuthenticatedMemoContext } from "@/features/memos/server";
import { TagManager } from "@/features/tags/tag-manager";

export default async function TagsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const pageValue = typeof params.page === "string" ? Number(params.page) : 1;
  const requestedPage = Number.isInteger(pageValue) && pageValue > 0 ? Math.min(pageValue, 10000) : 1;
  const pageSize = 20;
  const { supabase } = await getAuthenticatedMemoContext();
  const readPage = (page: number) =>
    supabase.rpc("list_user_tags", { p_query: query.trim() || null }, { count: "exact" })
      .range((page - 1) * pageSize, page * pageSize - 1);
  let result = await readPage(requestedPage);
  if (result.error) throw new Error("Impossible de charger vos tags.");
  const count = result.count ?? 0;
  const page = getEffectivePage(requestedPage, count, pageSize);
  if (page !== requestedPage) {
    result = await readPage(page);
    if (result.error) throw new Error("Impossible de charger vos tags.");
  }
  const tags = result.data ?? [];
  const paginationParams = { ...params, q: query || undefined };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><div className="eyebrow">ORGANISATION</div><h1>Tags</h1><p>Gérez vos tags personnels et retrouvez les mémos associés.</p></div>
      </div>
      <form className="organization-toolbar panel tag-search-toolbar" method="get" action="/tags">
        <label className="organization-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Rechercher un tag</span>
          <input type="search" name="q" defaultValue={query} placeholder="Rechercher un tag…" />
        </label>
        <button className="button button-secondary button-small" type="submit">Rechercher</button>
        {query && <Link className="text-link" href="/tags">Effacer</Link>}
      </form>
      {query && <p className="tag-list-summary">{count} résultat{count === 1 ? "" : "s"} pour « {query} ».</p>}
      <TagManager tags={tags} />
      <Pagination basePath="/tags" count={count} page={page} pageSize={pageSize} searchParams={paginationParams} />
    </div>
  );
}

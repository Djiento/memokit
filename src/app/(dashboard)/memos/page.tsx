import Link from "next/link";
import { Plus } from "lucide-react";

import { MemoFiltersForm } from "@/features/memos/memo-filters-form";
import { MemoList } from "@/features/memos/memo-list";
import { getAuthenticatedMemoContext, getMemoCards, getMemoOptions, parseMemoFilters } from "@/features/memos/server";

export default async function MemosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseMemoFilters(params);
  const { user } = await getAuthenticatedMemoContext();
  const [options, result] = await Promise.all([
    getMemoOptions(user.id),
    getMemoCards(user.id, filters),
  ]);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><div className="eyebrow">BIBLIOTHÈQUE</div><h1>Mes mémos</h1><p>Toutes vos connaissances techniques, réunies au même endroit.</p></div>
        <Link className="button button-primary" href="/memos/nouveau"><Plus size={16} /> Nouveau mémo</Link>
      </div>
      <MemoFiltersForm key={JSON.stringify(params)} options={options} params={params} />
      <MemoList ownerId={user.id} options={options} cards={result.cards} count={result.count} page={result.page} pageSize={result.pageSize} searchParams={params} />
    </div>
  );
}

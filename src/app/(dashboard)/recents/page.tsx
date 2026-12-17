import { MemoFiltersForm } from "@/features/memos/memo-filters-form";
import { MemoList } from "@/features/memos/memo-list";
import { getAuthenticatedMemoContext, getMemoOptions, getRecentMemoCards, parseMemoFilters } from "@/features/memos/server";

export default async function RecentMemosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseMemoFilters(params);
  const { user } = await getAuthenticatedMemoContext();
  const [options, result] = await Promise.all([
    getMemoOptions(user.id),
    getRecentMemoCards(user.id, filters),
  ]);
  const recentlyViewedAt = Object.fromEntries(
    result.cards.map((card) => [card.id, card.last_viewed_at]),
  );

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><div className="eyebrow">VOTRE ACTIVITÉ</div><h1>Mémos récents</h1><p>Reprenez rapidement les mémos que vous avez consultés.</p></div>
      </div>
      <MemoFiltersForm key={JSON.stringify(params)} basePath="/recents" options={options} params={params} recentOnly />
      <MemoList
        ownerId={user.id}
        options={options}
        cards={result.cards}
        count={result.count}
        page={result.page}
        pageSize={result.pageSize}
        searchParams={params}
        basePath="/recents"
        recentlyViewedAt={recentlyViewedAt}
        emptyTitle="Aucune consultation récente"
        emptyDescription="Les mémos que vous ouvrez apparaîtront ici pour vous aider à reprendre votre travail."
        emptyActionHref="/memos"
        emptyActionLabel="Parcourir les mémos"
      />
    </div>
  );
}

import { MemoList } from "@/features/memos/memo-list";
import { MemoFiltersForm } from "@/features/memos/memo-filters-form";
import { getAuthenticatedMemoContext, getMemoCards, getMemoOptions, parseMemoFilters } from "@/features/memos/server";

export default async function FavoritesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const parsedFilters = parseMemoFilters(params);
  const filters = {
    ...parsedFilters,
    sort: typeof params.sort === "string" ? parsedFilters.sort : "favorited" as const,
  };
  const hasFilters = Object.entries(params).some(([key, value]) =>
    key !== "page" && (Array.isArray(value) ? value.length > 0 : Boolean(value)),
  );
  const { user } = await getAuthenticatedMemoContext();
  const [options, result] = await Promise.all([
    getMemoOptions(user.id),
    getMemoCards(user.id, filters, { favoritesOnly: true }),
  ]);

  return (
    <div className="page-stack">
      <div className="page-heading"><div><div className="eyebrow">VOTRE SÉLECTION</div><h1>Favoris</h1><p>Les mémos importants, toujours à portée de main.</p></div></div>
      <MemoFiltersForm key={JSON.stringify(params)} basePath="/favoris" options={options} params={params} />
      <MemoList
        ownerId={user.id}
        options={options}
        cards={result.cards}
        count={result.count}
        page={result.page}
        pageSize={result.pageSize}
        searchParams={params}
        basePath="/favoris"
        emptyTitle={hasFilters ? "Aucun favori ne correspond" : "Pas encore de favoris"}
        emptyDescription={hasFilters
          ? "Essayez d’ajuster vos critères ou réinitialisez les filtres."
          : "Ajoutez des mémos à vos favoris pour les retrouver rapidement."}
        emptyActionHref="/memos"
        emptyActionLabel="Parcourir les mémos"
      />
    </div>
  );
}

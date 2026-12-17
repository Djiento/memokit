import { Library, Plus } from "lucide-react";

import { createPersonalResourceAction } from "@/app/actions/resources";
import { PersonalResourceForm, ResourceBrowser } from "@/features/resources/resource-browser";
import { parseResourceFilters } from "@/features/resources/filters";
import { getAuthenticatedMemoContext } from "@/features/memos/server";
import { getResourceCategories, getResourcePage } from "@/features/resources/server";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ResourceLibraryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { filters, error: filterError } = parseResourceFilters(params);
  const { supabase, user } = await getAuthenticatedMemoContext();
  const scope = filters.source === "all" ? "all" : filters.source;
  const [categories, result] = await Promise.all([
    getResourceCategories(supabase),
    getResourcePage(supabase, filters, { scope }),
  ]);
  const createError = params.error === "validation"
    ? "Certains champs sont invalides. Vérifiez le nom, le type et les URL HTTPS."
    : null;

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><div className="eyebrow">DÉCOUVERTE</div><h1>Bibliothèque technologique</h1><p>Explorez des ressources vérifiées et enregistrez celles qui vous intéressent.</p></div>
        <span className="resource-heading-icon"><Library size={19} /></span>
      </div>
      {createError && <p className="resource-alert" role="alert">{createError}</p>}
      <details className="panel resource-create-panel">
        <summary><Plus size={17} /> Ajouter une ressource</summary>
        <PersonalResourceForm
          categories={categories}
          action={createPersonalResourceAction}
          returnTo="/bibliotheque"
        />
      </details>
      <ResourceBrowser
        ownerId={user.id}
        basePath="/bibliotheque"
        filters={filters}
        rows={result.rows}
        count={result.count}
        page={result.page}
        pageSize={result.pageSize}
        categories={categories}
        searchParams={params}
        scope={scope}
        filterError={filterError}
      />
    </div>
  );
}

import Link from "next/link";
import { BookmarkPlus } from "lucide-react";

import { createPersonalResourceAction } from "@/app/actions/resources";
import { ResourceBrowser, PersonalResourceForm } from "@/features/resources/resource-browser";
import { parseResourceFilters } from "@/features/resources/filters";
import { getAuthenticatedMemoContext } from "@/features/memos/server";
import { getResourceCategories, getResourcePage } from "@/features/resources/server";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function PersonalResourceLibraryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const parsed = parseResourceFilters(params);
  const filters = { ...parsed.filters };
  if (params.source === undefined) filters.source = "all";
  const { supabase, user } = await getAuthenticatedMemoContext();
  const [categories, result] = await Promise.all([
    getResourceCategories(supabase),
    getResourcePage(supabase, filters, { scope: "saved" }),
  ]);
  const formError = params.error === "validation"
    ? "Certains champs sont invalides. Vérifiez le nom, le type et les URL HTTPS."
    : null;

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><div className="eyebrow">ESPACE PERSONNEL</div><h1>Ma bibliothèque</h1><p>Organisez vos ressources, vos favoris, vos essais et votre suivi.</p></div>
        <Link className="button button-secondary" href="/bibliotheque">Découvrir des ressources</Link>
      </div>
      {params.deleted === "1" && <p className="resource-success" role="status">La ressource personnelle a été supprimée.</p>}
      {formError && <p className="resource-alert" role="alert">{formError}</p>}
      <p className="resource-info-note">Les statuts, dates de test et favoris sont vos déclarations personnelles. « Utilisé » ne signifie pas que MemoKit a vérifié une installation locale.</p>
      <details className="panel resource-create-panel">
        <summary><BookmarkPlus size={17} /> Ajouter une ressource personnelle</summary>
        <PersonalResourceForm
          categories={categories}
          action={createPersonalResourceAction}
          returnTo="/ma-bibliotheque"
        />
      </details>
      <ResourceBrowser
        ownerId={user.id}
        basePath="/ma-bibliotheque"
        filters={filters}
        rows={result.rows}
        count={result.count}
        page={result.page}
        pageSize={result.pageSize}
        categories={categories}
        searchParams={params}
        scope="saved"
        filterError={parsed.error}
        editable
      />
    </div>
  );
}

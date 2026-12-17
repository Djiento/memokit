import { Plus, Puzzle } from "lucide-react";

import { createPersonalResourceAction } from "@/app/actions/resources";
import { PersonalResourceForm, ResourceBrowser } from "@/features/resources/resource-browser";
import { parseResourceFilters } from "@/features/resources/filters";
import { getAuthenticatedMemoContext } from "@/features/memos/server";
import { getResourceCategories, getResourcePage } from "@/features/resources/server";
import type { ResourceType } from "@/features/resources/types";

type SearchParams = Record<string, string | string[] | undefined>;
const pluginTypes: ResourceType[] = ["PLUGIN", "EXTENSION"];

export default async function PluginsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const parsed = parseResourceFilters(params);
  const unsupportedType = parsed.filters.type && !pluginTypes.includes(parsed.filters.type);
  const filters = unsupportedType ? { ...parsed.filters, type: undefined } : parsed.filters;
  const filterError = unsupportedType
    ? "Le type sélectionné ne fait pas partie des plugins et extensions."
    : parsed.error;
  const { supabase, user } = await getAuthenticatedMemoContext();
  const scope = filters.source === "all" ? "all" : filters.source;
  const [categories, result] = await Promise.all([
    getResourceCategories(supabase),
    getResourcePage(supabase, filters, { scope, allowedTypes: pluginTypes }),
  ]);
  const createError = params.error === "validation"
    ? "Certains champs sont invalides. Vérifiez le nom et les URL HTTPS."
    : null;

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><div className="eyebrow">RÉPERTOIRE</div><h1>Plugins et extensions</h1><p>Retrouvez des outils d’éditeur et des plugins de développement à conserver ou essayer.</p></div>
        <span className="resource-heading-icon"><Puzzle size={19} /></span>
      </div>
      {createError && <p className="resource-alert" role="alert">{createError}</p>}
      <p className="resource-info-note">MemoKit est une application web : il ne détecte pas les extensions installées dans VS Code. Le statut « Utilisé » reste une déclaration personnelle.</p>
      <details className="panel resource-create-panel">
        <summary><Plus size={17} /> Ajouter un plugin ou une extension</summary>
        <PersonalResourceForm
          categories={categories}
          action={createPersonalResourceAction}
          allowedTypes={pluginTypes}
          defaultResourceType="PLUGIN"
          returnTo="/plugins"
        />
      </details>
      <ResourceBrowser
        ownerId={user.id}
        basePath="/plugins"
        filters={filters}
        rows={result.rows}
        count={result.count}
        page={result.page}
        pageSize={result.pageSize}
        categories={categories}
        searchParams={params}
        scope={scope}
        allowedTypes={pluginTypes}
        filterError={filterError}
      />
    </div>
  );
}

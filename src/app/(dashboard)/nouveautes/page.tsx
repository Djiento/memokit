import Link from "next/link";
import { ArrowRight, CalendarDays, ExternalLink, Rss } from "lucide-react";

import { markResourceUpdateSeenAction } from "@/app/actions/resources";
import { Pagination } from "@/features/memos/pagination";
import { getAuthenticatedMemoContext } from "@/features/memos/server";
import { parseResourceUpdateFilters } from "@/features/resources/filters";
import { getEffectivePage } from "@/features/memos/pagination-utils";
import { getVerifiedUpdateHref } from "@/features/resources/verification";
import { ResourceSubmitButton } from "@/features/resources/resource-actions";

type SearchParams = Record<string, string | string[] | undefined>;
type ResourceUpdateRow = {
  update_id: string | null;
  resource_id: string | null;
  version: string | null;
  title: string | null;
  description: string | null;
  release_url: string | null;
  source: string | null;
  released_at: string | null;
  discovered_at: string | null;
};
const PAGE_SIZE = 12;

function formattedDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(value));
}

export default async function ResourceUpdatesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { filters, error: filterError } = parseResourceUpdateFilters(params);
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: trackedRows, error: trackedError } = await supabase
    .from("user_resource_library")
    .select("resource_id")
    .eq("user_id", user.id)
    .eq("track_updates", true)
    .is("deleted_at", null);
  if (trackedError) throw new Error("Impossible de charger vos préférences de veille.");
  const trackedIds = [...new Set(trackedRows.map((row) => row.resource_id))];
  const trackedResourcesResult = trackedIds.length
    ? await supabase
        .from("developer_resources")
        .select("id, name, resource_type, icon_key")
        .in("id", trackedIds)
        .eq("is_active", true)
        .is("deleted_at", null)
    : { data: [], error: null };
  if (trackedResourcesResult.error) throw new Error("Impossible de charger les ressources suivies.");
  const trackedResources = trackedResourcesResult.data ?? [];
  const allowedIds = new Set(trackedResources.map((resource) => resource.id));
  const selectedResource = filters.resource && allowedIds.has(filters.resource) ? filters.resource : undefined;

  const readUnreadPage = (page: number) => {
    let query = supabase
      .from("user_unread_resource_updates")
      .select("*", { count: "exact" })
      .eq("user_id", user.id);
    if (selectedResource) query = query.eq("resource_id", selectedResource);
    return query
      .order("released_at", { ascending: false, nullsFirst: false })
      .order("discovered_at", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  };
  const readSeenPage = (page: number) => {
    let query = supabase
      .from("user_seen_resource_updates")
      .select(
        "update_id, seen_at, resource_updates!user_seen_resource_updates_update_id_fkey!inner(resource_id, version, title, description, release_url, source, released_at, discovered_at)",
        { count: "exact" },
      )
      .eq("user_id", user.id)
      .in("resource_updates.resource_id", trackedIds)
      .order("seen_at", { ascending: false });
    if (selectedResource) query = query.eq("resource_updates.resource_id", selectedResource);
    return query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  };

  let updates: ResourceUpdateRow[] = [];
  let count = 0;
  let page = 1;
  if (filters.status === "read" && trackedIds.length) {
    let seenResult = await readSeenPage(filters.page);
    if (seenResult.error) throw new Error("Impossible de charger les nouveautés consultées.");
    count = seenResult.count ?? 0;
    page = getEffectivePage(filters.page, count, PAGE_SIZE);
    if (page !== filters.page) {
      seenResult = await readSeenPage(page);
      if (seenResult.error) throw new Error("Impossible de charger les nouveautés consultées.");
    }
    updates = (seenResult.data ?? []).flatMap((seen) => {
      const update = seen.resource_updates;
      return update ? [{ ...update, update_id: seen.update_id }] : [];
    });
  } else if (filters.status === "unread" && trackedIds.length) {
    let unreadResult = await readUnreadPage(filters.page);
    if (unreadResult.error) throw new Error("Impossible de charger les nouveautés non consultées.");
    count = unreadResult.count ?? 0;
    page = getEffectivePage(filters.page, count, PAGE_SIZE);
    if (page !== filters.page) {
      unreadResult = await readUnreadPage(page);
      if (unreadResult.error) throw new Error("Impossible de charger les nouveautés non consultées.");
    }
    updates = unreadResult.data ?? [];
  }

  const resourceIds = [...new Set(updates.flatMap((update) => update.resource_id ? [update.resource_id] : []))];
  const pageResourcesResult = resourceIds.length
    ? await supabase
        .from("developer_resources")
        .select("id, name, resource_type, icon_key, website_url, documentation_url, repository_url, marketplace_url, owner_id, is_system")
        .in("id", resourceIds)
    : { data: [], error: null };
  if (pageResourcesResult.error) throw new Error("Impossible de charger les ressources des nouveautés.");
  const resourceMap = new Map((pageResourcesResult.data ?? []).map((resource) => [resource.id, resource]));
  const paginationParams = { ...params, resource: selectedResource, status: filters.status };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><div className="eyebrow">VEILLE PERSONNELLE</div><h1>Nouveautés</h1><p>Les nouveautés déjà présentes dans MemoKit pour les ressources que vous suivez.</p></div>
        <span className="resource-heading-icon"><Rss size={19} /></span>
      </div>
      <p className="resource-info-note">Aucune synchronisation automatique GitHub ou npm n’est active. Cette liste reflète uniquement les nouveautés disponibles dans les données de MemoKit.</p>
      {filterError && <p className="resource-alert" role="status">{filterError}</p>}
      <form className="panel resource-update-filter" action="/nouveautes" method="get">
        <label>
          <span>État</span>
          <select name="status" defaultValue={filters.status}>
            <option value="unread">Non consultées</option>
            <option value="read">Consultées</option>
          </select>
        </label>
        <label>
          <span>Ressource suivie</span>
          <select name="resource" defaultValue={selectedResource ?? ""}>
            <option value="">Toutes mes ressources suivies</option>
            {trackedResources.map((resource) => <option value={resource.id} key={resource.id}>{resource.name}</option>)}
          </select>
        </label>
        <button className="button button-primary" type="submit">Filtrer</button>
      </form>
      {filters.status === "read" && (
        <p className="resource-info-note">L’historique des nouveautés consultées est conservé. Le modèle actuel ne permet pas de les marquer à nouveau comme non consultées.</p>
      )}

      {updates.length ? (
        <div className="resource-update-list">
          {updates.map((update) => {
            if (!update.update_id || !update.resource_id) return null;
            const resource = resourceMap.get(update.resource_id);
            if (!resource) return null;
            const verifiedHref = getVerifiedUpdateHref(
              update.release_url,
              resource,
              resource.owner_id === null && resource.is_system,
            );
            return (
              <article className="panel resource-update-card" key={update.update_id}>
                <div className="resource-update-content">
                  <p className="resource-update-resource"><span className="resource-icon"><Rss size={16} /></span><Link href={`/bibliotheque/${resource.id}`}>{resource.name}</Link></p>
                  <h2>{update.title}</h2>
                  {update.version && <span className="resource-update-version">{update.version}</span>}
                  {update.description && <p className="resource-update-description">{update.description}</p>}
                  <div className="resource-release-meta">
                    <span><CalendarDays size={13} />{update.released_at ? formattedDate(update.released_at) : update.discovered_at ? `Ajoutée le ${formattedDate(update.discovered_at)}` : "Date inconnue"}</span>
                    <span>Source : {update.source}</span>
                    {verifiedHref
                      ? <a href={verifiedHref} target="_blank" rel="noopener noreferrer">Source vérifiée <ExternalLink size={13} /></a>
                      : update.release_url && <span>URL masquée : domaine source non vérifié</span>}
                  </div>
                </div>
                <div className="resource-update-actions">
                  <Link className="button button-secondary button-small" href={`/bibliotheque/${resource.id}`}>Voir la ressource <ArrowRight size={14} /></Link>
                  {filters.status === "unread" && (
                    <form action={markResourceUpdateSeenAction}>
                      <input type="hidden" name="updateId" value={update.update_id} />
                      <ResourceSubmitButton label="Marquer comme consultée" pendingLabel="Mise à jour…" className="button button-primary button-small" />
                    </form>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="panel resource-empty">
          <div className="resource-empty-icon"><Rss size={20} /></div>
          <h2>{filters.status === "read" ? "Aucune nouveauté consultée" : "Aucune nouveauté non consultée"}</h2>
          <p>{trackedResources.length
            ? filters.status === "read"
              ? "Les nouveautés que vous consultez apparaîtront ici."
              : "Aucune mise à jour disponible pour les ressources suivies."
            : "Ajoutez une ressource à votre bibliothèque et activez son suivi pour consulter les nouveautés disponibles."}</p>
          <Link className="button button-secondary" href={trackedResources.length ? "/ma-bibliotheque" : "/bibliotheque"}>{trackedResources.length ? "Gérer mes ressources" : "Découvrir la bibliothèque"} <ArrowRight size={14} /></Link>
        </section>
      )}
      <Pagination basePath="/nouveautes" count={count} page={page} pageSize={PAGE_SIZE} searchParams={paginationParams} />
    </div>
  );
}

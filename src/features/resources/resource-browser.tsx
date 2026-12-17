import Link from "next/link";
import { ArrowDownUp, ArrowRight, ExternalLink, Plus, Search, Star } from "lucide-react";
import type { ReactNode } from "react";

import {
  addResourceToLibraryAction,
  createPersonalResourceUpdateAction,
  removeResourceFromLibraryAction,
  updatePersonalResourceUpdateAction,
  updateResourceLibraryEntryAction,
} from "@/app/actions/resources";
import { OrganizationIcon } from "@/features/organization/organization-icon";
import { Pagination } from "@/features/memos/pagination";
import { ResourceSubmitButton } from "@/features/resources/resource-actions";
import { ResourceRowsSnapshot } from "@/features/offline/resource-snapshot";
import {
  resourceStatusLabels,
  resourceStatuses,
  resourceIconKeys,
  resourceTypeLabels,
  resourceTypes,
  type ResourceCategoryOption,
  type ResourceFilters,
  type ResourceSearchRow,
  type ResourceType,
} from "@/features/resources/types";

export function ResourceBrowser({
  ownerId,
  basePath,
  filters,
  rows,
  count,
  page,
  pageSize,
  categories,
  searchParams,
  scope,
  allowedTypes,
  filterError,
  editable = false,
}: {
  ownerId: string;
  basePath: string;
  filters: ResourceFilters;
  rows: ResourceSearchRow[];
  count: number;
  page: number;
  pageSize: number;
  categories: ResourceCategoryOption[];
  searchParams: Record<string, string | string[] | undefined>;
  scope: "official" | "personal" | "all" | "saved";
  allowedTypes?: ResourceType[];
  filterError: string | null;
  editable?: boolean;
}) {
  const availableTypes = allowedTypes ?? resourceTypes;
  return (
    <>
      <ResourceRowsSnapshot ownerId={ownerId} resources={rows} />
      <form className="resource-filter-panel panel" action={basePath} method="get">
        <label className="resource-search">
          <span>Rechercher</span>
          <span className="resource-search-input">
            <Search size={16} aria-hidden="true" />
            <input name="q" type="search" maxLength={120} defaultValue={filters.q} placeholder="Nom, description, éditeur, package ou catégorie" />
          </span>
        </label>
        <div className="resource-filter-grid">
          <label>
            <span>Éditeur</span>
            <input name="publisher" maxLength={160} defaultValue={filters.publisher} placeholder="Filtrer par éditeur" />
          </label>
          <label>
            <span>Type</span>
            <select name="type" defaultValue={filters.type ?? ""}>
              <option value="">Tous les types</option>
              {availableTypes.map((type) => <option value={type} key={type}>{resourceTypeLabels[type]}</option>)}
            </select>
          </label>
          <label>
            <span>Catégorie</span>
            <select name="category" defaultValue={filters.category ?? ""}>
              <option value="">Toutes les catégories</option>
              {categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label>
            <span>Origine</span>
            <select name="source" defaultValue={filters.source}>
              <option value="official">Catalogue officiel</option>
              <option value="personal">Mes ressources personnelles</option>
              <option value="all">Toutes les origines</option>
            </select>
          </label>
          <label>
            <span>Statut personnel</span>
            <select name="status" defaultValue={filters.status ?? ""}>
              <option value="">Tous les statuts</option>
              {resourceStatuses.map((status) => <option value={status} key={status}>{resourceStatusLabels[status]}</option>)}
            </select>
          </label>
          <label>
            <span>Tri</span>
            <select name="sort" defaultValue={filters.sort}>
              <option value="updated">Récemment actualisées</option>
              <option value="recent">Récemment ajoutées</option>
              <option value="name">Nom</option>
            </select>
          </label>
          <label>
            <span>Suivi des nouveautés</span>
            <select name="tracking" defaultValue={filters.tracking}>
              <option value="all">Toutes</option>
              <option value="followed">Suivies</option>
              <option value="unfollowed">Non suivies</option>
            </select>
          </label>
        </div>
        <div className="resource-filter-footer">
          <label className="resource-checkbox">
            <input type="checkbox" name="favorites" value="true" defaultChecked={filters.favoritesOnly} />
            <span>Favoris uniquement</span>
          </label>
          <button className="button button-primary" type="submit"><ArrowDownUp size={15} /> Appliquer les filtres</button>
        </div>
      </form>

      {filterError && <p className="resource-alert" role="status">{filterError}</p>}
      <div className="resource-results-heading">
        <p>{count} ressource{count === 1 ? "" : "s"} trouvée{count === 1 ? "" : "s"}</p>
        {scope === "saved" && <Link className="text-link" href="/ma-bibliotheque">Gérer ma bibliothèque <ArrowRight size={14} /></Link>}
      </div>
      {rows.length ? (
        <div className="resource-grid">
          {rows.map((resource) => <ResourceCard key={resource.id} resource={resource} editable={editable} />)}
        </div>
      ) : (
        <section className="panel resource-empty">
          <div className="resource-empty-icon"><Search size={20} /></div>
          <h2>Aucune ressource trouvée</h2>
          <p>Essayez d’élargir votre recherche ou de modifier les filtres.</p>
        </section>
      )}
      <Pagination basePath={basePath} count={count} page={page} pageSize={pageSize} searchParams={searchParams} />
    </>
  );
}

function ResourceCard({ resource, editable }: { resource: ResourceSearchRow; editable: boolean }) {
  return (
    <article className="resource-card panel">
      <div className="resource-card-heading">
        <span className="resource-icon"><OrganizationIcon iconKey={resource.icon_key} size={20} /></span>
        <span className="resource-type-chip">{resourceTypeLabels[resource.resource_type]}</span>
        {resource.is_favorite && <span className="resource-favorite-chip" aria-label="Favori"><Star size={13} fill="currentColor" /></span>}
      </div>
      <h2><Link href={`/bibliotheque/${resource.id}`}>{resource.name}</Link></h2>
      <span className="resource-origin-label">
        {resource.owner_id === null ? "Catalogue officiel" : "Ressource personnelle"}
      </span>
      <p className="resource-card-description">{resource.description || "Aucune description disponible."}</p>
      <div className="resource-card-meta">
        {resource.publisher && <span>{resource.publisher}</span>}
        {resource.latest_version && <span>Version {resource.latest_version}</span>}
      </div>
      {resource.category_names.length > 0 && (
        <div className="resource-category-chips">
          {resource.category_names.slice(0, 3).map((name) => <span className="resource-category-chip" key={name}>{name}</span>)}
        </div>
      )}
      {resource.library_entry_id && resource.user_status && (
        <p className="resource-saved-state">
          <span className={`resource-status-chip status-${resource.user_status.toLowerCase()}`}>{resourceStatusLabels[resource.user_status]}</span>
          {resource.track_updates && <span className="resource-tracking-label">Nouveautés suivies</span>}
        </p>
      )}
      <div className="resource-card-actions">
        <Link className="button button-secondary button-small" href={`/bibliotheque/${resource.id}`}>Consulter <ArrowRight size={14} /></Link>
        {resource.library_entry_id ? (
          <Link className="resource-action-link" href="/ma-bibliotheque"><Star size={14} /> Dans ma bibliothèque</Link>
        ) : (
          <form action={addResourceToLibraryAction}>
            <input type="hidden" name="resourceId" value={resource.id} />
            <ResourceSubmitButton label="Ajouter" pendingLabel="Ajout…" className="button button-primary button-small">
              <Plus size={14} />
            </ResourceSubmitButton>
          </form>
        )}
      </div>
      {resource.resource_type === "PLUGIN" || resource.resource_type === "EXTENSION" ? (
        resource.marketplace_url && <a className="resource-marketplace-link" href={resource.marketplace_url} target="_blank" rel="noopener noreferrer">{resource.owner_id === null ? "Marketplace" : "Marketplace renseignée"} <ExternalLink size={13} /></a>
      ) : null}
      {editable && resource.library_entry_id && <ResourceLibraryControls resource={resource} />}
    </article>
  );
}

function ResourceLibraryControls({ resource }: { resource: ResourceSearchRow }) {
  if (!resource.library_entry_id) return null;
  return (
    <details className="resource-management">
      <summary>Notes et suivi personnel</summary>
      <form action={updateResourceLibraryEntryAction} className="resource-management-form">
        <input type="hidden" name="libraryId" value={resource.library_entry_id} />
        <label>
          <span>Statut</span>
          <select name="status" defaultValue={resource.user_status ?? "WANT_TO_TRY"}>
            {resourceStatuses.map((status) => <option value={status} key={status}>{resourceStatusLabels[status]}</option>)}
          </select>
        </label>
        <ResourceSubmitButton label="Enregistrer le statut" pendingLabel="Enregistrement…" className="button button-secondary button-small" />
      </form>
      <form action={updateResourceLibraryEntryAction} className="resource-management-form">
        <input type="hidden" name="libraryId" value={resource.library_entry_id} />
        <label>
          <span>Notes personnelles</span>
          <textarea name="notes" rows={3} maxLength={10000} defaultValue={resource.personal_notes ?? ""} />
        </label>
        <div className="resource-management-inline">
          <label>
            <span>Évaluation</span>
            <select name="rating" defaultValue={resource.personal_rating?.toString() ?? ""}>
              <option value="">Aucune</option>
              {[1, 2, 3, 4, 5].map((rating) => <option value={rating} key={rating}>{rating} / 5</option>)}
            </select>
          </label>
          <label>
            <span>Dernier test</span>
            <input type="date" name="lastTestedAt" defaultValue={resource.last_tested_at?.slice(0, 10) ?? ""} />
          </label>
        </div>
        <ResourceSubmitButton label="Enregistrer mes notes" pendingLabel="Enregistrement…" className="button button-secondary button-small" />
      </form>
      <div className="resource-management-actions">
        <form action={updateResourceLibraryEntryAction}>
          <input type="hidden" name="libraryId" value={resource.library_entry_id} />
          <input type="hidden" name="favorite" value={resource.is_favorite ? "false" : "true"} />
          <ResourceSubmitButton
            label={resource.is_favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
            pendingLabel="Mise à jour…"
            className="resource-action-link"
          >
            <Star size={14} fill={resource.is_favorite ? "currentColor" : "none"} />
            {resource.is_favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
          </ResourceSubmitButton>
        </form>
        <form action={updateResourceLibraryEntryAction}>
          <input type="hidden" name="libraryId" value={resource.library_entry_id} />
          <input type="hidden" name="trackUpdates" value={resource.track_updates ? "false" : "true"} />
          <ResourceSubmitButton
            label={resource.track_updates ? "Arrêter le suivi" : "Suivre les nouveautés"}
            pendingLabel="Mise à jour…"
            className="resource-action-link"
          />
        </form>
        <form action={removeResourceFromLibraryAction}>
          <input type="hidden" name="resourceId" value={resource.id} />
          <ResourceSubmitButton
            label={resource.owner_id === null ? "Retirer de ma bibliothèque" : "Retirer mon association"}
            pendingLabel="Retrait…"
            className="resource-action-link resource-remove-link"
          />
        </form>
        {resource.owner_id !== null && (
          <Link className="resource-action-link" href={`/bibliotheque/${resource.id}`}>
            Modifier ou supprimer ma ressource
          </Link>
        )}
      </div>
      {resource.owner_id !== null && (
        <p className="resource-form-note">Retirer l’association ne supprime pas votre ressource personnelle.</p>
      )}
    </details>
  );
}

export function PersonalResourceForm({
  categories,
  resource,
  action,
  allowedTypes,
  defaultResourceType,
  returnTo,
}: {
  categories: ResourceCategoryOption[];
  allowedTypes?: ResourceType[];
  defaultResourceType?: ResourceType;
  returnTo?: string;
  resource?: {
    id: string;
    name: string;
    resource_type: ResourceType;
    publisher: string | null;
    description: string | null;
    website_url: string | null;
    documentation_url: string | null;
    repository_url: string | null;
    marketplace_url: string | null;
    package_name: string | null;
    external_identifier: string | null;
    latest_version: string | null;
    icon_key: string | null;
    category_id?: string;
  };
  action: (formData: FormData) => void | Promise<void>;
}) {
  const editing = Boolean(resource);
  const availableTypes = allowedTypes ?? resourceTypes;
  return (
    <form action={action} className="resource-editor-form">
      {resource && <input type="hidden" name="resourceId" value={resource.id} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <div className="resource-editor-grid">
        <label>
          <span>Nom <b>*</b></span>
          <input name="name" required maxLength={160} defaultValue={resource?.name ?? ""} />
        </label>
        <label>
          <span>Type <b>*</b></span>
          <select name="resourceType" required defaultValue={resource?.resource_type ?? defaultResourceType ?? "TOOL"}>
            {availableTypes.map((type) => <option value={type} key={type}>{resourceTypeLabels[type]}</option>)}
          </select>
        </label>
        <label>
          <span>Éditeur ou organisation</span>
          <input name="publisher" maxLength={160} defaultValue={resource?.publisher ?? ""} />
        </label>
        <label>
          <span>Catégorie</span>
          <select name="categoryId" defaultValue={resource?.category_id ?? ""}>
            <option value="">Aucune catégorie</option>
            {categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label className="resource-editor-wide">
          <span>Description</span>
          <textarea name="description" rows={3} maxLength={4000} defaultValue={resource?.description ?? ""} />
        </label>
        <label>
          <span>Site web (HTTPS)</span>
          <input name="websiteUrl" type="url" defaultValue={resource?.website_url ?? ""} />
        </label>
        <label>
          <span>Documentation (HTTPS)</span>
          <input name="documentationUrl" type="url" defaultValue={resource?.documentation_url ?? ""} />
        </label>
        <label>
          <span>Dépôt Git (HTTPS)</span>
          <input name="repositoryUrl" type="url" defaultValue={resource?.repository_url ?? ""} />
        </label>
        <label>
          <span>Marketplace (HTTPS)</span>
          <input name="marketplaceUrl" type="url" defaultValue={resource?.marketplace_url ?? ""} />
        </label>
        <label>
          <span>Nom du package</span>
          <input name="packageName" maxLength={255} defaultValue={resource?.package_name ?? ""} />
        </label>
        <label>
          <span>Identifiant externe ou marketplace</span>
          <input name="externalIdentifier" maxLength={255} defaultValue={resource?.external_identifier ?? ""} />
        </label>
        <label>
          <span>Version connue (facultatif)</span>
          <input name="latestVersion" maxLength={100} defaultValue={resource?.latest_version ?? ""} />
        </label>
        <label>
          <span>Icône MemoKit (facultative)</span>
          <select name="iconKey" defaultValue={resource?.icon_key ?? ""}>
            <option value="">Icône par défaut</option>
            {resourceIconKeys.map((iconKey) => <option value={iconKey} key={iconKey}>{iconKey}</option>)}
          </select>
        </label>
      </div>
      <p className="resource-form-note">Ces informations sont personnelles et ne seront pas publiées dans le catalogue officiel. MemoKit ne détecte pas les extensions installées sur votre ordinateur.</p>
      <ResourceSubmitButton
        label={editing ? "Enregistrer les modifications" : "Créer ma ressource"}
        pendingLabel={editing ? "Enregistrement…" : "Création…"}
        className="button button-primary"
      >
        {editing ? "Enregistrer les modifications" : "Créer ma ressource"} <ArrowRight size={15} />
      </ResourceSubmitButton>
    </form>
  );
}

export function ResourceUpdateForm({
  resourceId,
  update,
}: {
  resourceId: string;
  update?: {
    id: string;
    title: string;
    description: string | null;
    version: string | null;
    external_id: string | null;
    release_url: string | null;
    released_at: string | null;
  };
}) {
  const action = update ? updatePersonalResourceUpdateAction : createPersonalResourceUpdateAction;
  return (
    <form action={action} className="resource-update-editor">
      <input type="hidden" name="resourceId" value={resourceId} />
      {update && <input type="hidden" name="updateId" value={update.id} />}
      <label>
        <span>Titre <b>*</b></span>
        <input name="title" required maxLength={300} defaultValue={update?.title ?? ""} />
      </label>
      <label>
        <span>Version</span>
        <input name="version" maxLength={100} defaultValue={update?.version ?? ""} />
      </label>
      <label>
        <span>Date de publication</span>
        <input name="releasedAt" type="date" defaultValue={update?.released_at?.slice(0, 10) ?? ""} />
      </label>
      <label>
        <span>URL de la publication (HTTPS)</span>
        <input name="releaseUrl" type="url" defaultValue={update?.release_url ?? ""} />
      </label>
      <label>
        <span>Identifiant source</span>
        <input name="externalId" maxLength={255} defaultValue={update?.external_id ?? ""} />
      </label>
      <label className="resource-editor-wide">
        <span>Description</span>
        <textarea name="description" rows={3} maxLength={10000} defaultValue={update?.description ?? ""} />
      </label>
      <ResourceSubmitButton
        label={update ? "Enregistrer la nouveauté" : "Ajouter la nouveauté"}
        pendingLabel={update ? "Enregistrement…" : "Ajout…"}
        className="button button-secondary button-small"
      />
    </form>
  );
}

export function ResourceExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="resource-detail-link" href={href} target="_blank" rel="noopener noreferrer">{children}<ExternalLink size={14} /></a>;
}

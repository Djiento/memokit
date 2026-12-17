import Link from "next/link";
import { ArrowLeft, BookmarkPlus, CalendarDays, ExternalLink, Star } from "lucide-react";
import { notFound } from "next/navigation";

import {
  addResourceToLibraryAction,
  deletePersonalResourceAction,
  deletePersonalResourceUpdateAction,
  updatePersonalResourceAction,
  updateResourceLibraryEntryAction,
} from "@/app/actions/resources";
import { OrganizationIcon } from "@/features/organization/organization-icon";
import { getAuthenticatedMemoContext } from "@/features/memos/server";
import {
  PersonalResourceForm,
  ResourceExternalLink,
  ResourceUpdateForm,
} from "@/features/resources/resource-browser";
import { ConfirmResourceActionForm, ResourceSubmitButton } from "@/features/resources/resource-actions";
import { getResourceCategories } from "@/features/resources/server";
import { getVerifiedUpdateHref } from "@/features/resources/verification";
import { ResourceRowsSnapshot } from "@/features/offline/resource-snapshot";
import { resourceStatusLabels, resourceStatuses, resourceTypeLabels } from "@/features/resources/types";
import { resourceIdSchema } from "@/features/resources/validation";

function formattedDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(value));
}

export default async function ResourceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; updated?: string; update?: string }>;
}) {
  const [{ id }, query, { supabase, user }] = await Promise.all([
    params,
    searchParams,
    getAuthenticatedMemoContext(),
  ]);
  if (!resourceIdSchema.safeParse(id).success) notFound();

  const { data: resource, error: resourceError } = await supabase
    .from("developer_resources")
    .select("*")
    .eq("id", id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .maybeSingle();
  if (resourceError) throw new Error("Impossible de charger cette ressource.");
  if (!resource || (resource.owner_id !== null && resource.owner_id !== user.id)) notFound();
  const isPersonal = resource.owner_id === user.id && !resource.is_system;

  const [categoryLinks, libraryResult, updatesResult, categories] = await Promise.all([
    supabase.from("developer_resource_category_links").select("category_id").eq("resource_id", resource.id),
    supabase
      .from("user_resource_library")
      .select("*")
      .eq("user_id", user.id)
      .eq("resource_id", resource.id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("resource_updates")
      .select("id, external_id, title, description, source, release_url, version, released_at, discovered_at")
      .eq("resource_id", resource.id)
      .order("released_at", { ascending: false, nullsFirst: false })
      .order("discovered_at", { ascending: false })
      .limit(isPersonal ? 100 : 5),
    getResourceCategories(supabase),
  ]);
  if (categoryLinks.error || libraryResult.error || updatesResult.error) {
    throw new Error("Impossible de charger les catégories, notes ou nouveautés de cette ressource.");
  }
  const categoryIds = categoryLinks.data.map((link) => link.category_id);
  const linkedCategories = categories.filter((category) => categoryIds.includes(category.id));
  const libraryEntry = libraryResult.data;
  const offlineResource = {
    ...resource,
    category_names: linkedCategories.map((category) => category.name),
    library_entry_id: libraryEntry?.id ?? null,
    is_favorite: libraryEntry?.is_favorite ?? false,
    user_status: libraryEntry?.status ?? null,
    personal_notes: libraryEntry?.personal_notes ?? null,
  };

  return (
    <div className="page-stack">
      <ResourceRowsSnapshot ownerId={user.id} resources={[offlineResource]} />
      <Link className="text-link resource-back-link" href="/bibliotheque"><ArrowLeft size={15} /> Retour à la bibliothèque</Link>
      {query.created === "1" && <p className="resource-success" role="status">Votre ressource personnelle a été créée et ajoutée à votre bibliothèque.</p>}
      {query.updated === "1" && <p className="resource-success" role="status">Votre ressource personnelle a été mise à jour.</p>}
      {query.update === "created" && <p className="resource-success" role="status">La nouveauté personnelle a été ajoutée.</p>}
      {query.update === "updated" && <p className="resource-success" role="status">La nouveauté personnelle a été mise à jour.</p>}
      {query.update === "deleted" && <p className="resource-success" role="status">La nouveauté personnelle a été supprimée.</p>}
      <section className="panel resource-detail-panel">
        <div className="resource-detail-heading">
          <span className="resource-icon resource-icon-large"><OrganizationIcon iconKey={resource.icon_key} size={25} /></span>
          <div>
            <div className="eyebrow">{resourceTypeLabels[resource.resource_type]}{isPersonal ? " · Ressource personnelle" : " · Catalogue officiel"}</div>
            <h1>{resource.name}</h1>
            {resource.publisher && <p>Par {resource.publisher}</p>}
          </div>
        </div>
        <p className="resource-detail-description">{resource.description || "Aucune description disponible."}</p>
        <div className="resource-category-chips">
          {linkedCategories.map((category) => <span className="resource-category-chip" key={category.id}>{category.name}</span>)}
        </div>
        <div className="resource-detail-facts">
          {resource.package_name && <div><span>Package</span><strong>{resource.package_name}</strong></div>}
          {resource.latest_version && <div><span>Version connue</span><strong>{resource.latest_version}</strong></div>}
          {resource.latest_release_at && <div><span>Dernière publication connue</span><strong>{formattedDate(resource.latest_release_at)}</strong></div>}
          {resource.created_at && <div><span>{isPersonal ? "Créée le" : "Ajoutée au catalogue le"}</span><strong>{formattedDate(resource.created_at)}</strong></div>}
          {resource.updated_at && <div><span>Informations actualisées le</span><strong>{formattedDate(resource.updated_at)}</strong></div>}
        </div>
        <div className="resource-detail-links">
          {resource.website_url && <ResourceExternalLink href={resource.website_url}>{isPersonal ? "Site renseigné" : "Site officiel"}</ResourceExternalLink>}
          {resource.documentation_url && <ResourceExternalLink href={resource.documentation_url}>{isPersonal ? "Documentation renseignée" : "Documentation"}</ResourceExternalLink>}
          {resource.repository_url && <ResourceExternalLink href={resource.repository_url}>{isPersonal ? "Dépôt renseigné" : "Dépôt Git"}</ResourceExternalLink>}
          {resource.marketplace_url && <ResourceExternalLink href={resource.marketplace_url}>{isPersonal ? "Marketplace renseignée" : "Marketplace"}</ResourceExternalLink>}
        </div>
        {resource.external_identifier && <p className="resource-detail-id">Identifiant externe : <code>{resource.external_identifier}</code></p>}
      </section>

      <section className="panel resource-personal-panel">
        <div className="section-heading"><div><h2>Mon suivi personnel</h2><p>Notes, statut et favoris restent privés à votre compte.</p></div></div>
        {libraryEntry ? (
          <div className="resource-personal-controls">
            <span className={`resource-status-chip status-${libraryEntry.status.toLowerCase()}`}>{resourceStatusLabels[libraryEntry.status]}</span>
            <span className="resource-added-date">Ajoutée à ma bibliothèque le {formattedDate(libraryEntry.added_at)}</span>
            <form action={updateResourceLibraryEntryAction} className="resource-inline-form">
              <input type="hidden" name="libraryId" value={libraryEntry.id} />
              <label><span>Statut</span><select name="status" defaultValue={libraryEntry.status}>{resourceStatuses.map((status) => <option value={status} key={status}>{resourceStatusLabels[status]}</option>)}</select></label>
              <ResourceSubmitButton label="Enregistrer" pendingLabel="Enregistrement…" className="button button-secondary button-small" />
            </form>
            <form action={updateResourceLibraryEntryAction}>
              <input type="hidden" name="libraryId" value={libraryEntry.id} />
              <input type="hidden" name="favorite" value={libraryEntry.is_favorite ? "false" : "true"} />
              <ResourceSubmitButton
                label={libraryEntry.is_favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
                pendingLabel="Mise à jour…"
                className="resource-action-link"
              >
                <Star size={15} fill={libraryEntry.is_favorite ? "currentColor" : "none"} />
                {libraryEntry.is_favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
              </ResourceSubmitButton>
            </form>
            <form action={updateResourceLibraryEntryAction}>
              <input type="hidden" name="libraryId" value={libraryEntry.id} />
              <input type="hidden" name="trackUpdates" value={libraryEntry.track_updates ? "false" : "true"} />
              <ResourceSubmitButton
                label={libraryEntry.track_updates ? "Désactiver le suivi des nouveautés" : "Suivre les nouveautés"}
                pendingLabel="Mise à jour…"
                className="resource-action-link"
              />
            </form>
            {libraryEntry.personal_notes && <p className="resource-personal-note">{libraryEntry.personal_notes}</p>}
          </div>
        ) : (
          <form action={addResourceToLibraryAction}>
            <input type="hidden" name="resourceId" value={resource.id} />
            <ResourceSubmitButton label="Ajouter à ma bibliothèque" pendingLabel="Ajout…" className="button button-primary">
              <BookmarkPlus size={15} /> Ajouter à ma bibliothèque
            </ResourceSubmitButton>
          </form>
        )}
        {libraryEntry?.status === "USING" && <p className="resource-info-note">« Utilisé » indique votre déclaration personnelle. MemoKit ne vérifie pas l’installation locale.</p>}
      </section>

      {isPersonal && (
        <section className="panel resource-edit-panel">
          <div className="section-heading"><div><h2>Modifier ma ressource</h2><p>Cette ressource n’apparaît pas comme une référence officielle.</p></div></div>
          <PersonalResourceForm
            categories={categories}
            resource={{ ...resource, category_id: linkedCategories[0]?.id ?? "" }}
            action={updatePersonalResourceAction}
          />
          <div className="resource-delete-form">
            <ConfirmResourceActionForm
              action={deletePersonalResourceAction}
              fieldName="resourceId"
              value={resource.id}
              label="Supprimer ma ressource personnelle"
              confirmMessage={`Supprimer la ressource personnelle « ${resource.name} » ? Elle sera retirée de votre bibliothèque et ne sera pas publiée au catalogue officiel.`}
            />
          </div>
        </section>
      )}

      <section className="panel resource-updates-panel">
        <div className="section-heading"><div><h2>Nouveautés disponibles</h2><p>Uniquement les informations déjà enregistrées dans MemoKit.</p></div><Link className="text-link" href="/nouveautes">Ma veille <ArrowRightIcon /></Link></div>
        {updatesResult.data.length ? (
          <div className="resource-release-list">
            {updatesResult.data.map((update) => {
              const verifiedHref = getVerifiedUpdateHref(
                update.release_url,
                resource,
                resource.owner_id === null && resource.is_system,
              );
              return (
                <article className="resource-release" key={update.id}>
                  <div className="resource-release-heading"><h3>{update.title}</h3>{update.version && <span>{update.version}</span>}</div>
                  {update.description && <p>{update.description}</p>}
                  <div className="resource-release-meta">
                    <span><CalendarDays size={13} />{update.released_at ? formattedDate(update.released_at) : `Ajoutée le ${formattedDate(update.discovered_at)}`}</span>
                    <span>Source : {update.source}</span>
                    {verifiedHref
                      ? <a href={verifiedHref} target="_blank" rel="noopener noreferrer">Source vérifiée <ExternalLink size={13} /></a>
                      : update.release_url && <span>URL masquée : domaine source non vérifié</span>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="resource-empty-inline">Aucune nouveauté n’est enregistrée pour cette ressource. Aucune synchronisation automatique n’est active.</p>
        )}
        {isPersonal && (
          <div className="resource-update-management">
            <h3>Gérer les nouveautés de ma ressource</h3>
            <p className="resource-info-note">Ces informations sont privées à cette ressource personnelle. Les nouveautés du catalogue officiel restent en lecture seule.</p>
            <ResourceUpdateForm resourceId={resource.id} />
            {updatesResult.data.map((update) => (
              <div className="resource-update-entry" key={update.id}>
                <div className="resource-update-entry-heading">
                  <strong>{update.title}{update.version ? ` · ${update.version}` : ""}</strong>
                  <div className="resource-update-entry-actions">
                    <details>
                      <summary>Modifier</summary>
                      <ResourceUpdateForm resourceId={resource.id} update={update} />
                    </details>
                    <ConfirmResourceActionForm
                      action={deletePersonalResourceUpdateAction}
                      fieldName="updateId"
                      value={update.id}
                      label="Supprimer"
                      confirmMessage={`Supprimer la nouveauté « ${update.title} » de « ${resource.name} » ?`}
                    />
                  </div>
                </div>
              </div>
            ))}
            {updatesResult.data.length === 100 && (
              <p className="resource-info-note">Affichage limité aux 100 nouveautés les plus récentes pour cette ressource.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function ArrowRightIcon() {
  return <ExternalLink size={13} aria-hidden="true" />;
}

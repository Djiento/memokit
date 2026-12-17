"use client";

import Link from "next/link";
import { useState } from "react";
import { useActionState } from "react";
import { FolderKanban, Search } from "lucide-react";

import {
  deleteCollectionAction,
  saveCollectionAction,
} from "@/app/actions/organization";
import { DeleteButton } from "@/features/organization/delete-button";
import { OrganizationIcon } from "@/features/organization/organization-icon";
import type { OrganizationActionState } from "@/features/organization/types";
import { iconKeys } from "@/features/organization/validation";

export type CollectionRecord = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon_key: string | null;
  position: number;
  technology_id: string;
};

type TechnologyOption = { id: string; name: string; category_id: string; owner_id: string | null };
type SaveAction = (
  state: OrganizationActionState,
  formData: FormData,
) => Promise<OrganizationActionState>;

function CollectionForm({
  technologies,
  collection,
  onCancel,
}: {
  technologies: TechnologyOption[];
  collection?: CollectionRecord;
  onCancel?: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveCollectionAction as SaveAction, {});

  return (
    <form action={formAction} className="organization-form">
      {collection && <input type="hidden" name="id" value={collection.id} />}
      <div className="organization-form-grid">
        <label>
          Nom
          <input name="name" required maxLength={100} defaultValue={collection?.name ?? ""} />
        </label>
        <label>
          Technologie
          <select name="technologyId" required defaultValue={collection?.technology_id ?? ""}>
            <option value="" disabled>Choisir une technologie</option>
            {technologies.map((technology) => <option value={technology.id} key={technology.id}>{technology.name}</option>)}
          </select>
        </label>
        <label>
          Icône
          <select name="iconKey" defaultValue={collection?.icon_key ?? "FolderKanban"}>
            <option value="">Icône par défaut</option>
            {iconKeys.map((icon) => <option value={icon} key={icon}>{icon}</option>)}
          </select>
        </label>
        <label>
          Position
          <input name="position" type="number" min={0} max={100000} defaultValue={collection?.position ?? 0} />
        </label>
        <label className="organization-form-wide">
          Description
          <textarea name="description" rows={3} maxLength={1000} defaultValue={collection?.description ?? ""} />
        </label>
      </div>
      {state.error && <p className="memo-form-error" role="alert">{state.error}</p>}
      {state.success && <p className="memo-success" role="status">{state.success}</p>}
      <div className="organization-form-actions">
        {onCancel && <button className="button button-secondary" type="button" onClick={onCancel}>Annuler</button>}
        <button className="button button-primary" type="submit" disabled={pending || technologies.length === 0}>
          {pending ? "Enregistrement…" : collection ? "Enregistrer" : "Créer la collection"}
        </button>
      </div>
    </form>
  );
}

export function CollectionManager({
  collections,
  technologies,
  memoCounts,
  initialTechnologyId = "",
}: {
  collections: CollectionRecord[];
  technologies: TechnologyOption[];
  memoCounts: Record<string, number>;
  initialTechnologyId?: string;
}) {
  const [search, setSearch] = useState("");
  const [technologyFilter, setTechnologyFilter] = useState(initialTechnologyId);
  const [editing, setEditing] = useState<CollectionRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const technologyMap = new Map(technologies.map((technology) => [technology.id, technology]));
  const visibleCollections = collections.filter((collection) =>
    (!technologyFilter || collection.technology_id === technologyFilter) &&
    `${collection.name} ${collection.description ?? ""}`.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );

  return (
    <div className="organization-page-content">
      <div className="organization-toolbar panel">
        <label className="organization-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Rechercher une collection</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher une collection…"
          />
        </label>
        <label className="organization-filter">
          <span className="sr-only">Filtrer par technologie</span>
          <select value={technologyFilter} onChange={(event) => setTechnologyFilter(event.target.value)}>
            <option value="">Toutes les technologies</option>
            {technologies.map((technology) => <option key={technology.id} value={technology.id}>{technology.name}</option>)}
          </select>
        </label>
        <button
          type="button"
          className="button button-primary"
          onClick={() => {
            setEditing(null);
            setCreating((value) => !value);
          }}
          disabled={technologies.length === 0}
        >
          {creating ? "Fermer" : "Nouvelle collection"}
        </button>
      </div>
      {creating && (
        <section className="panel organization-editor">
          <h2>Créer une collection</h2>
          <p>Les mémos de la collection restent associés à la technologie choisie.</p>
          <CollectionForm technologies={technologies} />
        </section>
      )}
      {editing && (
        <section className="panel organization-editor">
          <h2>Modifier {editing.name}</h2>
          <CollectionForm key={editing.id} technologies={technologies} collection={editing} onCancel={() => setEditing(null)} />
        </section>
      )}
      {visibleCollections.length ? (
        <div className="collection-grid">
          {visibleCollections.map((collection) => {
            const technology = technologyMap.get(collection.technology_id);
            const count = memoCounts[collection.id] ?? 0;
            return (
              <article className="panel collection-card" key={collection.id}>
                <span className="settings-icon"><OrganizationIcon iconKey={collection.icon_key} /></span>
                <div className="organization-title-row">
                  <h2>{collection.name}</h2>
                  <span className="settings-badge">COLLECTION</span>
                </div>
                <p className="collection-technology">{technology?.name ?? "Technologie indisponible"}</p>
                {collection.description && <p className="collection-description">{collection.description}</p>}
                <div className="collection-card-footer">
                  <span>{count} mémo{count === 1 ? "" : "s"}</span>
                  <Link className="text-link" href={`/memos?collection=${collection.id}`}>Voir les mémos</Link>
                </div>
                <div className="organization-card-actions">
                  <button className="button button-secondary button-small" type="button" onClick={() => { setCreating(false); setEditing(collection); }}>Modifier</button>
                  <DeleteButton
                    action={deleteCollectionAction}
                    id={collection.id}
                    label="Supprimer"
                    confirmMessage={`Supprimer « ${collection.name} » ? Les mémos seront conservés sans collection.`}
                  />
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="panel empty-panel">
          <div className="empty-state">
            <span className="empty-icon"><FolderKanban size={22} /></span>
            <h3>{search || technologyFilter ? "Aucune collection trouvée" : "Aucune collection"}</h3>
            <p>{technologies.length
              ? "Les collections sont facultatives. Créez-en une pour regrouper les mémos d’une technologie."
              : "Ajoutez d’abord une technologie avant de créer une collection."}</p>
          </div>
        </section>
      )}
    </div>
  );
}

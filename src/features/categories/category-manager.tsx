"use client";

import { useState } from "react";
import { useActionState } from "react";
import Link from "next/link";

import {
  deleteCategoryAction,
  saveCategoryAction,
} from "@/app/actions/organization";
import { DeleteButton } from "@/features/organization/delete-button";
import { OrganizationIcon } from "@/features/organization/organization-icon";
import type { OrganizationActionState } from "@/features/organization/types";
import { iconKeys } from "@/features/organization/validation";

export type CategoryRecord = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon_key: string | null;
  color: string | null;
  owner_id: string | null;
  is_system: boolean;
  position: number;
};

type CategoryStats = { technologies: number; memos: number };
type SaveAction = (
  state: OrganizationActionState,
  formData: FormData,
) => Promise<OrganizationActionState>;

function CategoryForm({
  category,
  onCancel,
}: {
  category?: CategoryRecord;
  onCancel?: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveCategoryAction as SaveAction, {});

  return (
    <form action={formAction} className="organization-form">
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="organization-form-grid">
        <label>
          Nom
          <input name="name" required maxLength={80} defaultValue={category?.name ?? ""} />
        </label>
        <label>
          Icône
          <select name="iconKey" defaultValue={category?.icon_key ?? "Layers3"}>
            <option value="">Icône par défaut</option>
            {iconKeys.map((icon) => <option value={icon} key={icon}>{icon}</option>)}
          </select>
        </label>
        <label>
          Couleur
          <input name="color" type="color" defaultValue={category?.color ?? "#6674DC"} />
        </label>
        <label>
          Position
          <input name="position" type="number" min={0} max={100000} defaultValue={category?.position ?? 0} />
        </label>
        <label className="organization-form-wide">
          Description
          <textarea name="description" rows={3} maxLength={500} defaultValue={category?.description ?? ""} />
        </label>
      </div>
      {state.error && <p className="memo-form-error" role="alert">{state.error}</p>}
      {state.success && <p className="memo-success" role="status">{state.success}</p>}
      <div className="organization-form-actions">
        {onCancel && <button className="button button-secondary" type="button" onClick={onCancel}>Annuler</button>}
        <button className="button button-primary" type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : category ? "Enregistrer" : "Créer la catégorie"}
        </button>
      </div>
    </form>
  );
}

export function CategoryManager({
  categories,
  stats,
}: {
  categories: CategoryRecord[];
  stats: Record<string, CategoryStats>;
}) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const visibleCategories = categories.filter((category) =>
    `${category.name} ${category.description ?? ""}`.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );

  return (
    <>
      <div className="organization-toolbar panel">
        <label className="organization-search">
          <span className="sr-only">Rechercher une catégorie</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher une catégorie…"
          />
        </label>
        <button
          type="button"
          className="button button-primary"
          onClick={() => {
            setEditing(null);
            setCreating((value) => !value);
          }}
        >
          {creating ? "Fermer" : "Nouvelle catégorie"}
        </button>
      </div>
      {creating && <section className="panel organization-editor"><h2>Créer une catégorie personnelle</h2><CategoryForm /></section>}
      {editing && (
        <section className="panel organization-editor">
          <h2>Modifier {editing.name}</h2>
          <CategoryForm key={editing.id} category={editing} onCancel={() => setEditing(null)} />
        </section>
      )}
      {visibleCategories.length ? (
        <div className="category-card-grid organization-grid">
          {visibleCategories.map((category) => {
            const count = stats[category.id] ?? { technologies: 0, memos: 0 };
            const personal = category.owner_id !== null;
            return (
              <article className="panel category-card organization-card" key={category.id}>
                <span className="settings-icon" style={category.color ? { color: category.color } : undefined}>
                  <OrganizationIcon iconKey={category.icon_key} />
                </span>
                <div className="organization-title-row">
                  <h2>{category.name}</h2>
                  <span className={`settings-badge ${personal ? "" : "official-badge"}`}>
                    {personal ? "PERSONNELLE" : "OFFICIELLE"}
                  </span>
                </div>
                {category.description && <p>{category.description}</p>}
                <footer className="organization-card-footer">
                  <span>{count.technologies} technologie{count.technologies === 1 ? "" : "s"}</span>
                  <span>{count.memos} mémo{count.memos === 1 ? "" : "s"}</span>
                </footer>
                <div className="organization-card-actions">
                  <Link className="text-link" href={`/memos?category=${category.id}`}>Voir les mémos</Link>
                  {personal && (
                    <>
                      <button className="button button-secondary button-small" type="button" onClick={() => { setCreating(false); setEditing(category); }}>Modifier</button>
                      <DeleteButton
                        action={deleteCategoryAction}
                        id={category.id}
                        confirmMessage={`Archiver la catégorie « ${category.name} » ?`}
                        disabled={count.technologies > 0}
                      />
                    </>
                  )}
                </div>
                {personal && count.technologies > 0 && (
                  <p className="organization-hint">Déplacez d’abord les technologies pour archiver cette catégorie.</p>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <section className="panel empty-panel">
          <div className="empty-state">
            <span className="empty-icon"><OrganizationIcon iconKey="Layers3" size={22} /></span>
            <h3>{search ? "Aucun résultat" : "Aucune catégorie disponible"}</h3>
            <p>{search ? "Essayez un autre terme de recherche." : "Créez une catégorie personnelle pour organiser vos technologies."}</p>
          </div>
        </section>
      )}
    </>
  );
}

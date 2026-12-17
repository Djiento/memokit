"use client";

import Link from "next/link";
import { useState } from "react";
import { useActionState } from "react";
import { Boxes, Search } from "lucide-react";

import {
  deleteTechnologyAction,
  saveTechnologyAction,
  toggleOfficialTechnologyAction,
} from "@/app/actions/organization";
import { DeleteButton } from "@/features/organization/delete-button";
import { OrganizationIcon } from "@/features/organization/organization-icon";
import type { CategoryRecord } from "@/features/categories/category-manager";
import type { OrganizationActionState } from "@/features/organization/types";

export type TechnologyRecord = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon_key: string | null;
  color: string | null;
  category_id: string;
  owner_id: string | null;
  is_system: boolean;
  position: number;
};

type SaveAction = (
  state: OrganizationActionState,
  formData: FormData,
) => Promise<OrganizationActionState>;

function TechnologyForm({
  categories,
  technology,
  onCancel,
}: {
  categories: CategoryRecord[];
  technology?: TechnologyRecord;
  onCancel?: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveTechnologyAction as SaveAction, {});

  return (
    <form action={formAction} className="organization-form">
      {technology && <input type="hidden" name="id" value={technology.id} />}
      <div className="organization-form-grid">
        <label>
          Nom
          <input name="name" required maxLength={100} defaultValue={technology?.name ?? ""} />
        </label>
        <label>
          Catégorie
          <select name="categoryId" required defaultValue={technology?.category_id ?? ""}>
            <option value="" disabled>Choisir une catégorie</option>
            {categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label>
          Icône
          <select name="iconKey" defaultValue={technology?.icon_key ?? "Boxes"}>
            <option value="">Icône par défaut</option>
            {["Boxes", "Code2", "Database", "GitBranch", "PanelsTopLeft", "Server", "Terminal", "Wrench"].map((icon) => (
              <option value={icon} key={icon}>{icon}</option>
            ))}
          </select>
        </label>
        <label>
          Couleur
          <input name="color" type="color" defaultValue={technology?.color ?? "#6674DC"} />
        </label>
        <label>
          Position
          <input name="position" type="number" min={0} max={100000} defaultValue={technology?.position ?? 0} />
        </label>
        <label className="organization-form-wide">
          Description
          <textarea name="description" rows={3} maxLength={1000} defaultValue={technology?.description ?? ""} />
        </label>
      </div>
      {state.error && <p className="memo-form-error" role="alert">{state.error}</p>}
      {state.success && <p className="memo-success" role="status">{state.success}</p>}
      <div className="organization-form-actions">
        {onCancel && <button className="button button-secondary" type="button" onClick={onCancel}>Annuler</button>}
        <button className="button button-primary" type="submit" disabled={pending || categories.length === 0}>
          {pending ? "Enregistrement…" : technology ? "Enregistrer" : "Créer la technologie"}
        </button>
      </div>
    </form>
  );
}

function OfficialTechnologyButton({
  technologyId,
  inWorkspace,
}: {
  technologyId: string;
  inWorkspace: boolean;
}) {
  const [state, formAction, pending] = useActionState(toggleOfficialTechnologyAction, {});
  return (
    <form action={formAction} className="official-technology-action">
      <input type="hidden" name="technologyId" value={technologyId} />
      <input type="hidden" name="operation" value={inWorkspace ? "remove" : "add"} />
      <button className="button button-secondary button-small" type="submit" disabled={pending}>
        {pending ? "Mise à jour…" : inWorkspace ? "Retirer de mon espace" : "Ajouter à mon espace"}
      </button>
      {state.error && <p className="memo-form-error" role="alert">{state.error}</p>}
      {state.success && <p className="memo-success" role="status">{state.success}</p>}
    </form>
  );
}

export function TechnologyManager({
  categories,
  technologies,
  memoCounts,
  workspaceTechnologyIds,
  initialTechnologyId = "",
}: {
  categories: CategoryRecord[];
  technologies: TechnologyRecord[];
  memoCounts: Record<string, number>;
  workspaceTechnologyIds: string[];
  initialTechnologyId?: string;
}) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [editing, setEditing] = useState<TechnologyRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const categoryMap = new Map(categories.map((category) => [category.id, category.name]));
  const visibleTechnologies = technologies.filter((technology) =>
    (!categoryFilter || technology.category_id === categoryFilter) &&
    `${technology.name} ${technology.description ?? ""}`.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );

  return (
    <div className="organization-page-content">
      <div className="organization-toolbar panel">
        <label className="organization-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Rechercher une technologie</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher une technologie…"
          />
        </label>
        <label className="organization-filter">
          <span className="sr-only">Filtrer par catégorie</span>
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="">Toutes les catégories</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <button
          type="button"
          className="button button-primary"
          onClick={() => {
            setEditing(null);
            setCreating((value) => !value);
          }}
        >
          {creating ? "Fermer" : "Nouvelle technologie"}
        </button>
      </div>
      {creating && (
        <section className="panel organization-editor">
          <h2>Créer une technologie personnelle</h2>
          <TechnologyForm categories={categories} />
        </section>
      )}
      {editing && (
        <section className="panel organization-editor">
          <h2>Modifier {editing.name}</h2>
          <TechnologyForm key={editing.id} categories={categories} technology={editing} onCancel={() => setEditing(null)} />
        </section>
      )}
      {initialTechnologyId && technologies.some((item) => item.id === initialTechnologyId) && (
        <p className="memo-success" role="status">Technologie ajoutée. Elle est disponible pour vos mémos.</p>
      )}
      {visibleTechnologies.length ? (
        <div className="technology-library">
          {visibleTechnologies.map((technology) => {
            const personal = technology.owner_id !== null;
            const inWorkspace = workspaceTechnologyIds.includes(technology.id);
            const memos = memoCounts[technology.id] ?? 0;
            return (
              <article className="panel technology-library-card" key={technology.id}>
                <span className="settings-icon" style={technology.color ? { color: technology.color } : undefined}>
                  <OrganizationIcon iconKey={technology.icon_key} />
                </span>
                <div className="technology-library-info">
                  <div className="organization-title-row">
                    <h2>{technology.name}</h2>
                    <span className={`settings-badge ${personal ? "" : "official-badge"}`}>
                      {personal ? "PERSONNELLE" : "OFFICIELLE"}
                    </span>
                  </div>
                  <p className="technology-library-category">{categoryMap.get(technology.category_id) ?? "Catégorie indisponible"}</p>
                  {technology.description && <p className="technology-library-description">{technology.description}</p>}
                  <div className="technology-library-meta">
                    <span>{memos} mémo{memos === 1 ? "" : "s"}</span>
                    <Link className="text-link" href={`/memos?technology=${technology.id}`}>Consulter les mémos</Link>
                    {personal && <Link className="text-link" href={`/collections?technology=${technology.id}`}>Collections</Link>}
                  </div>
                </div>
                {personal ? (
                  <div className="organization-actions-column">
                    <button className="button button-secondary button-small" type="button" onClick={() => { setCreating(false); setEditing(technology); }}>Modifier</button>
                    <DeleteButton
                      action={deleteTechnologyAction}
                      id={technology.id}
                      confirmMessage={`Archiver la technologie « ${technology.name} » ?`}
                      disabled={memos > 0}
                    />
                    {memos > 0 && <span className="organization-hint">Utilisée par des mémos</span>}
                  </div>
                ) : (
                  <div className="organization-actions-column">
                    <OfficialTechnologyButton technologyId={technology.id} inWorkspace={inWorkspace} />
                    <span className="organization-hint">
                      {inWorkspace ? "Disponible dans les formulaires de mémo." : "Ajoutez-la pour l’utiliser dans vos mémos."}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <section className="panel empty-panel">
          <div className="empty-state">
            <span className="empty-icon"><Boxes size={22} /></span>
            <h3>{search || categoryFilter ? "Aucun résultat" : "Aucune technologie disponible"}</h3>
            <p>{search || categoryFilter ? "Modifiez vos filtres ou votre recherche." : "Créez une technologie personnelle pour pouvoir créer des mémos."}</p>
          </div>
        </section>
      )}
    </div>
  );
}

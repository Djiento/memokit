"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import type { MemoOptions } from "@/features/memos/types";

type SearchParams = Record<string, string | string[] | undefined>;

function values(params: SearchParams, key: string) {
  const value = params[key];
  return typeof value === "string" ? [value] : value ?? [];
}

function value(params: SearchParams, key: string) {
  const item = params[key];
  return typeof item === "string" ? item : "";
}

export function MemoFiltersForm({
  basePath = "/memos",
  options,
  params,
  recentOnly = false,
}: {
  basePath?: string;
  options: MemoOptions;
  params: SearchParams;
  recentOnly?: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pending, startTransition] = useTransition();
  const tagIds = [...new Set([...values(params, "tag"), ...values(params, "tags")])];
  const sortLabels: Record<string, string> = {
    updated: "modification",
    created: "création",
    title: "titre",
    favorited: "ajout aux favoris",
    viewed: "consultation",
  };

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function submitFilters() {
    const form = formRef.current;
    if (!form) return;
    const query = new URLSearchParams();
    new FormData(form).forEach((field, key) => {
      if (typeof field === "string" && field) query.append(key, field);
    });
    const suffix = query.toString();
    startTransition(() => router.replace(suffix ? `${basePath}?${suffix}` : basePath, { scroll: false }));
  }

  function handleChange(event: React.ChangeEvent<HTMLFormElement>) {
    const target = event.nativeEvent.target;
    if (target instanceof HTMLInputElement && target.name === "q") {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(submitFilters, 350);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    submitFilters();
  }

  const activeFilters = [
    value(params, "q") && `Recherche : ${value(params, "q")}`,
    value(params, "type") && `Type : ${value(params, "type")}`,
    value(params, "category") &&
      `Catégorie : ${options.categories.find((item) => item.id === value(params, "category"))?.name ?? "sélectionnée"}`,
    value(params, "technology") &&
      `Technologie : ${options.technologies.find((item) => item.id === value(params, "technology"))?.name ?? "sélectionnée"}`,
    !recentOnly && value(params, "collection") &&
      `Collection : ${options.collections.find((item) => item.id === value(params, "collection"))?.name ?? "sélectionnée"}`,
    !recentOnly && tagIds.length > 0 &&
      `Tags : ${tagIds.map((id) => options.tags.find((item) => item.id === id)?.name ?? "sélectionné").join(", ")}`,
    !recentOnly && value(params, "favorite") === "true" && "Favoris uniquement",
    !recentOnly && value(params, "visibility") &&
      `Visibilité : ${value(params, "visibility")}`,
    !recentOnly && value(params, "createdFrom") && `Créé après : ${value(params, "createdFrom")}`,
    !recentOnly && value(params, "createdTo") && `Créé avant : ${value(params, "createdTo")}`,
    !recentOnly && value(params, "updatedFrom") && `Modifié après : ${value(params, "updatedFrom")}`,
    !recentOnly && value(params, "updatedTo") && `Modifié avant : ${value(params, "updatedTo")}`,
    !recentOnly && value(params, "sort") && `Tri : ${sortLabels[value(params, "sort")] ?? "personnalisé"}`,
    !recentOnly && value(params, "direction") === "asc" && "Ordre croissant",
  ].filter((item): item is string => Boolean(item));

  return (
    <div className="memo-filter-stack">
      <form
        ref={formRef}
        className="memo-filters panel"
        action={basePath}
        method="get"
        onChange={handleChange}
        onSubmit={(event) => {
          event.preventDefault();
          if (timer.current) clearTimeout(timer.current);
          submitFilters();
        }}
      >
        <label className="memo-search-field">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Rechercher dans les mémos</span>
          <input type="search" name="q" defaultValue={value(params, "q")} placeholder="Titre, contenu, tags ou technologie…" />
        </label>
        <select name="type" defaultValue={value(params, "type")} aria-label="Filtrer par type">
          <option value="">Tous les types</option>
          {[
            ["COMMAND", "Commande"], ["CODE", "Code"], ["CONFIGURATION", "Configuration"],
            ["PROCEDURE", "Procédure"], ["NOTE", "Note"], ["SQL", "SQL"], ["SHORTCUT", "Raccourci"],
          ].map(([type, label]) => <option value={type} key={type}>{label}</option>)}
        </select>
        <select name="category" defaultValue={value(params, "category")} aria-label="Filtrer par catégorie">
          <option value="">Toutes les catégories</option>
          {options.categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select>
        <select name="technology" defaultValue={value(params, "technology")} aria-label="Filtrer par technologie">
          <option value="">Toutes les technologies</option>
          {options.technologies.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select>
        {!recentOnly && (
          <>
            <select name="collection" defaultValue={value(params, "collection")} aria-label="Filtrer par collection">
              <option value="">Toutes les collections</option>
              {options.collections.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
            </select>
            <label className="memo-multiselect-label">
              <span>Tags</span>
              <select name="tag" multiple defaultValue={tagIds} aria-label="Filtrer par un ou plusieurs tags">
                {options.tags.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
              </select>
            </label>
            <select name="favorite" defaultValue={value(params, "favorite")} aria-label="Filtrer les favoris">
              <option value="">Tous les mémos</option>
              <option value="true">Favoris uniquement</option>
            </select>
            <select name="visibility" defaultValue={value(params, "visibility")} aria-label="Filtrer par visibilité">
              <option value="">Toutes les visibilités</option>
              <option value="PRIVATE">Privé</option>
              <option value="UNLISTED">Non répertorié</option>
              <option value="PUBLIC">Public</option>
            </select>
            <label className="memo-date-filter">Créé après<input type="date" name="createdFrom" defaultValue={value(params, "createdFrom")} /></label>
            <label className="memo-date-filter">Créé avant<input type="date" name="createdTo" defaultValue={value(params, "createdTo")} /></label>
            <label className="memo-date-filter">Modifié après<input type="date" name="updatedFrom" defaultValue={value(params, "updatedFrom")} /></label>
            <label className="memo-date-filter">Modifié avant<input type="date" name="updatedTo" defaultValue={value(params, "updatedTo")} /></label>
          </>
        )}
        {!recentOnly && (
          <>
            <select name="sort" defaultValue={value(params, "sort") || (basePath === "/favoris" ? "favorited" : "updated")} aria-label="Trier par">
              <option value="updated">Dernière modification</option>
              <option value="created">Date de création</option>
              <option value="title">Ordre alphabétique</option>
              <option value="favorited">Ajout aux favoris</option>
              <option value="viewed">Dernière consultation</option>
            </select>
            <select name="direction" defaultValue={value(params, "direction") || "desc"} aria-label="Ordre de tri">
              <option value="desc">Décroissant / récents d’abord</option>
              <option value="asc">Croissant / anciens d’abord</option>
            </select>
          </>
        )}
        <button className="button button-secondary button-small" type="submit" disabled={pending}>
          {pending ? "Mise à jour…" : "Appliquer"}
        </button>
        <span className="sr-only" aria-live="polite">{pending ? "Mise à jour des résultats" : ""}</span>
      </form>
      {activeFilters.length > 0 && (
        <div className="memo-active-filters" aria-label="Filtres actifs">
          {activeFilters.map((filter) => <span className="memo-active-filter" key={filter}>{filter}</span>)}
          <button type="button" className="text-link" onClick={() => router.replace(basePath, { scroll: false })}>
            Réinitialiser les filtres
          </button>
        </div>
      )}
    </div>
  );
}

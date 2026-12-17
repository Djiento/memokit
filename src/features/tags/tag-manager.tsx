"use client";

import Link from "next/link";
import { useActionState } from "react";

import { deleteTagAction, saveTagAction } from "@/app/actions/tags";
import type { OrganizationActionState } from "@/features/organization/types";

type TagRow = {
  tag_id: string;
  name: string;
  slug: string;
  color: string | null;
  created_at: string;
  memo_count: number;
};

function TagForm({ tag }: { tag?: TagRow }) {
  const [state, formAction, pending] = useActionState<OrganizationActionState, FormData>(saveTagAction, {});

  return (
    <form action={formAction} className="tag-editor-form">
      {tag && <input type="hidden" name="id" value={tag.tag_id} />}
      <label>
        <span className="sr-only">{tag ? `Nom de ${tag.name}` : "Nom du nouveau tag"}</span>
        <input name="name" required maxLength={50} defaultValue={tag?.name ?? ""} placeholder="Nom du tag" />
      </label>
      <label className="tag-color-field">
        <span>Couleur</span>
        <input name="color" type="color" defaultValue={tag?.color ?? "#6674DC"} aria-label={`Couleur ${tag?.name ?? "du nouveau tag"}`} />
      </label>
      <button className="button button-secondary button-small" type="submit" disabled={pending}>
        {pending ? "Enregistrement…" : tag ? "Enregistrer" : "Créer le tag"}
      </button>
      {state.error && <p className="memo-form-error" role="alert">{state.error}</p>}
      {state.success && <p className="memo-success" role="status">{state.success}</p>}
    </form>
  );
}

function TagDeleteForm({ tag }: { tag: TagRow }) {
  const [state, formAction, pending] = useActionState<OrganizationActionState, FormData>(deleteTagAction, {});
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(`Supprimer le tag « ${tag.name} » ? Les mémos ne seront pas supprimés.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={tag.tag_id} />
      <button className="button button-secondary button-small" type="submit" disabled={pending}>
        {pending ? "Suppression…" : "Supprimer"}
      </button>
      {state.error && <p className="memo-form-error" role="alert">{state.error}</p>}
    </form>
  );
}

export function TagManager({ tags }: { tags: TagRow[] }) {
  return (
    <div className="tag-management-layout">
      <section className="panel tag-create-panel">
        <div className="section-heading"><div><h2>Créer un tag</h2><p>Les noms similaires (accents et casse) sont regroupés.</p></div></div>
        <TagForm />
      </section>
      {tags.length ? (
        <div className="tag-management-list">
          {tags.map((tag) => (
            <article className="panel tag-management-row" key={tag.tag_id}>
              <span className="memo-tag-chip" style={tag.color ? { borderColor: tag.color, color: tag.color } : undefined}>{tag.name}</span>
              <span className="tag-memo-count">{tag.memo_count} mémo{tag.memo_count === 1 ? "" : "s"}</span>
              <Link className="text-link" href={`/memos?tag=${encodeURIComponent(tag.tag_id)}`}>Voir les mémos</Link>
              <TagForm tag={tag} />
              <TagDeleteForm tag={tag} />
            </article>
          ))}
        </div>
      ) : (
        <section className="panel empty-panel">
          <div className="empty-state"><h3>Aucun tag pour le moment</h3><p>Créez un tag ici ou ajoutez-en un depuis un formulaire de mémo.</p></div>
        </section>
      )}
    </div>
  );
}

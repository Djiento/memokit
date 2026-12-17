import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Pencil } from "lucide-react";
import { notFound } from "next/navigation";
import { z } from "zod";

import { DeleteMemoButton, FavoriteButton } from "@/features/memos/memo-actions";
import { CopyButton } from "@/features/memos/copy-button";
import { MemoContentDisplay } from "@/features/memos/memo-content";
import { RecordMemoView } from "@/features/memos/record-memo-view";
import { MemoRowsSnapshot } from "@/features/offline/memo-snapshot";
import { getAuthenticatedMemoContext } from "@/features/memos/server";
import type { MemoType } from "@/features/memos/types";

const typeLabels: Record<MemoType, string> = {
  COMMAND: "Commande",
  CODE: "Code",
  CONFIGURATION: "Configuration",
  PROCEDURE: "Procédure",
  NOTE: "Note",
  SQL: "SQL",
  SHORTCUT: "Raccourci clavier",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" }).format(new Date(value));
}

export default async function MemoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ warning?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: memo, error } = await supabase
    .from("memos")
    .select("*")
    .eq("id", id)
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error("Impossible de charger ce mémo.");
  if (!memo) notFound();

  const [technologyResult, linkResult, favoriteResult, revisionsResult, collectionResult] = await Promise.all([
    supabase.from("technologies").select("id, name, category_id, owner_id").eq("id", memo.technology_id).maybeSingle(),
    supabase.from("memo_tags").select("tag_id").eq("memo_id", memo.id).eq("owner_id", user.id),
    supabase.from("favorites").select("id").eq("memo_id", memo.id).eq("owner_id", user.id).maybeSingle(),
    supabase
      .from("memo_revisions")
      .select("id, revision_number, title, description, content, code_language, memo_type, created_at")
      .eq("memo_id", memo.id)
      .eq("owner_id", user.id)
      .order("revision_number", { ascending: false })
      .limit(10),
    memo.collection_id
      ? supabase
          .from("collections")
          .select("id, name, technology_id")
          .eq("id", memo.collection_id)
          .eq("owner_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (technologyResult.error || linkResult.error || favoriteResult.error || revisionsResult.error || collectionResult.error) {
    throw new Error("Impossible de charger les relations ou l’historique de ce mémo.");
  }
  const technology = technologyResult.data;
  const [categoryResult, tagsResult] = await Promise.all([
    technology
      ? supabase.from("categories").select("id, name, owner_id").eq("id", technology.category_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    linkResult.data.length
      ?       supabase.from("tags").select("id, name, slug, color").eq("owner_id", user.id).in("id", linkResult.data.map((link) => link.tag_id))
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (categoryResult.error || tagsResult.error) throw new Error("Impossible de charger les catégories et tags.");
  const offlineMemo = {
    ...memo,
    technology,
    category: categoryResult.data,
    collection: collectionResult.data,
    tags: tagsResult.data,
    isFavorite: Boolean(favoriteResult.data),
    localLastViewedAt: new Date().toISOString(),
  };

  return (
    <div className="page-stack">
      <MemoRowsSnapshot ownerId={user.id} memos={[offlineMemo]} />
      <RecordMemoView memoId={memo.id} ownerId={user.id} />
      <div className="memo-back-row"><Link className="text-link" href="/memos"><ArrowLeft size={14} /> Tous les mémos</Link></div>
      {query.warning === "tags" && (
        <div className="memo-form-alert" role="status">Le mémo a été créé, mais certains tags n’ont pas pu être liés. Vous pourrez les réenregistrer en le modifiant.</div>
      )}
      <article className="panel memo-detail-panel">
        <header className="memo-detail-header">
          <div>
            <div className="memo-detail-badges">
              <span className="memo-type-badge">{typeLabels[memo.memo_type]}</span>
              <span className="memo-visibility">{memo.visibility === "PRIVATE" ? "Privé" : memo.visibility === "UNLISTED" ? "Non répertorié" : "Public"}</span>
            </div>
            <h1>{memo.title}</h1>
            {memo.description && <p className="memo-detail-description">{memo.description}</p>}
            <div className="memo-detail-meta">
              <span>{categoryResult.data?.name ?? "Catégorie indisponible"}</span>
              <span>{technology?.name ?? "Technologie indisponible"}</span>
              {collectionResult.data && <span>{collectionResult.data.name}</span>}
              {memo.code_language && <span>{memo.code_language}</span>}
            </div>
          </div>
          <div className="memo-detail-actions">
            <FavoriteButton memoId={memo.id} ownerId={user.id} active={Boolean(favoriteResult.data)} />
            <CopyButton content={memo.content} />
            <Link className="button button-secondary button-small" href={`/memos/${memo.id}/modifier`}><Pencil size={14} /> Modifier</Link>
            <DeleteMemoButton memoId={memo.id} ownerId={user.id} />
          </div>
        </header>
        {tagsResult.data.length > 0 && (
          <div className="memo-tags memo-detail-tags">{tagsResult.data.map((tag) => (
            <span className="memo-tag-chip" key={tag.id} style={tag.color ? { borderColor: tag.color, color: tag.color } : undefined}>
              {tag.name}
            </span>
          ))}</div>
        )}
        {memo.visibility === "UNLISTED" && <p className="memo-field-hint">Non répertorié reste privé dans le schéma actuel; aucun lien de partage n’est créé.</p>}
        <section className="memo-detail-content">
          <MemoContentDisplay memoType={memo.memo_type} content={memo.content} codeLanguage={memo.code_language} />
        </section>
        <footer className="memo-detail-footer">
          <span>Créé le {formatDate(memo.created_at)}</span>
          <span>Modifié le {formatDate(memo.updated_at)}</span>
          <span>Révision {memo.revision}</span>
        </footer>
      </article>

      <section className="panel memo-history-panel">
        <div className="section-heading"><div><h2>Historique des révisions</h2><p>Snapshots automatiques des états précédents.</p></div></div>
        {revisionsResult.data.length ? (
          <div className="memo-revision-list">
            {revisionsResult.data.map((revision) => (
              <details className="memo-revision" key={revision.id}>
                <summary><strong>Révision {revision.revision_number}</strong><span>{formatDate(revision.created_at)}</span><ArrowUpRight size={14} /></summary>
                <div className="memo-revision-content">
                  <h3>{revision.title}</h3>
                  {revision.description && <p>{revision.description}</p>}
                  <MemoContentDisplay memoType={revision.memo_type} content={revision.content} codeLanguage={revision.code_language} />
                </div>
              </details>
            ))}
          </div>
        ) : <p className="memo-history-empty">Aucune révision antérieure. Les modifications futures seront conservées automatiquement.</p>}
      </section>
    </div>
  );
}

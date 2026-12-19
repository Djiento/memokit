import Link from "next/link";

import { getAuthenticatedMemoContext } from "@/features/memos/server";
import { PublicationControls } from "@/features/community/publication-controls";

export default async function MesPublicationsPage() {
  const { supabase, user } = await getAuthenticatedMemoContext();
  const [memosResult, technologyResult, likesResult, commentsResult] = await Promise.all([
    supabase
      .from("memos")
      .select("id, title, technology_id, visibility, published_at, updated_at")
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .or("visibility.eq.PUBLIC,visibility.eq.UNLISTED")
      .order("updated_at", { ascending: false }),
    supabase.from("technologies").select("id, name").eq("is_active", true).is("deleted_at", null),
    supabase.from("memo_likes").select("memo_id"),
    supabase.from("memo_comments").select("memo_id").is("deleted_at", null),
  ]);
  if (memosResult.error || technologyResult.error) throw new Error("Impossible de charger vos publications.");
  const technologyMap = new Map(technologyResult.data.map((item) => [item.id, item.name]));
  const likedCounts = new Map<string, number>();
  for (const row of likesResult.data ?? []) likedCounts.set(row.memo_id, (likedCounts.get(row.memo_id) ?? 0) + 1);
  const commentCounts = new Map<string, number>();
  for (const row of commentsResult.data ?? []) commentCounts.set(row.memo_id, (commentCounts.get(row.memo_id) ?? 0) + 1);

  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <div className="eyebrow">COMMUNAUTÉ</div>
          <h1>Mes publications</h1>
          <p>Gérez la visibilité et les liens de partage de vos mémos.</p>
        </div>
        <Link className="button button-secondary" href="/communaute">Ouvrir la communauté</Link>
      </header>
      {memosResult.data.length ? (
        <div className="publication-grid">
          {memosResult.data.map((memo) => (
            <article className="panel publication-card" key={memo.id}>
              <div className="publication-card-heading">
                <div>
                  <span className={`publication-status publication-${memo.visibility.toLowerCase()}`}>
                    {memo.visibility === "PUBLIC" ? "Public" : "Lien privé"}
                  </span>
                  <h2>{memo.title}</h2>
                  <p>{technologyMap.get(memo.technology_id) ?? "Technologie"}</p>
                </div>
              </div>
              <div className="publication-stats">
                <span>♥ {likedCounts.get(memo.id) ?? 0}</span>
                <span>💬 {commentCounts.get(memo.id) ?? 0}</span>
              </div>
              <div className="publication-card-actions">
                <Link className="text-link" href={memo.visibility === "UNLISTED" ? `/communaute/memos/${memo.id}` : `/communaute/memos/${memo.id}`}>
                  Consulter
                </Link>
                <Link className="text-link" href={`/memos/${memo.id}/modifier`}>Modifier</Link>
              </div>
              <PublicationControls memoId={memo.id} visibility={memo.visibility} />
            </article>
          ))}
        </div>
      ) : (
        <section className="panel empty-panel">
          <div className="empty-state">
            <h3>Aucune publication active</h3>
            <p>Publiez un mémo depuis sa page de modification ou depuis votre bibliothèque.</p>
            <Link className="button button-primary" href="/memos">Voir mes mémos</Link>
          </div>
        </section>
      )}
    </div>
  );
}

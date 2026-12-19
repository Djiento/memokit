import Link from "next/link";
import { Search } from "lucide-react";

import { searchCommunityMemos } from "@/features/community/server";
import type { MemoType } from "@/features/memos/types";

export const dynamic = "force-dynamic";

const typeLabels: Record<MemoType, string> = {
  COMMAND: "Commande",
  CODE: "Code",
  CONFIGURATION: "Configuration",
  PROCEDURE: "Procédure",
  NOTE: "Note",
  SQL: "SQL",
  SHORTCUT: "Raccourci",
};

export default async function CommunityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const getString = (key: string) => typeof params[key] === "string" ? params[key] as string : undefined;
  const q = getString("q");
  const author = getString("author");
  const technology = getString("technology");
  const tag = getString("tag");
  const sort = getString("sort");
  const typeValue = getString("type");
  const type = typeValue && ["COMMAND", "CODE", "CONFIGURATION", "PROCEDURE", "NOTE", "SQL", "SHORTCUT"].includes(typeValue)
    ? typeValue as MemoType
    : undefined;
  const page = Number(getString("page") ?? "1");
  const result = await searchCommunityMemos({
    q,
    author,
    technology,
    tag,
    type,
    sort: sort === "popular" || sort === "updated" ? sort : "recent",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  });

  return (
    <main className="community-shell">
      <header className="community-header">
        <Link className="brand community-brand" href="/"><span>MemoKit</span></Link>
        <nav aria-label="Navigation communautaire">
          <Link href="/communaute">Communauté</Link>
          <Link href="/dashboard">Mon espace</Link>
        </nav>
      </header>
      <div className="community-page">
        <section className="community-heading">
          <div>
            <div className="eyebrow">CONNAISSANCES PARTAGÉES</div>
            <h1>Communauté</h1>
            <p>Découvrez des mémos techniques publiés par les développeurs MemoKit.</p>
          </div>
        </section>
        <form className="community-search" action="/communaute" method="get">
          <label htmlFor="community-query">Rechercher</label>
          <div className="community-search-row">
            <div className="community-search-input">
              <Search size={17} />
              <input id="community-query" name="q" defaultValue={q} placeholder="Titre, contenu, auteur, technologie…" />
            </div>
            <select name="type" defaultValue={type ?? ""} aria-label="Type de mémo">
              <option value="">Tous les types</option>
              {Object.entries(typeLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
            <select name="sort" defaultValue={sort ?? "recent"} aria-label="Tri">
              <option value="recent">Plus récents</option>
              <option value="popular">Plus appréciés</option>
              <option value="updated">Dernière modification</option>
            </select>
            <button className="button button-primary" type="submit">Rechercher</button>
          </div>
          <details className="community-filters">
            <summary>Filtres avancés</summary>
            <div>
              <input name="technology" defaultValue={technology} placeholder="Nom de technologie" aria-label="Technologie" />
              <input name="tag" defaultValue={tag} placeholder="Tag" aria-label="Tag" />
              <input name="author" defaultValue={author} placeholder="Auteur" aria-label="Auteur" />
            </div>
          </details>
        </form>

        <div className="community-results">
          <p className="community-result-count">{result.count} publication{result.count === 1 ? "" : "s"}</p>
          {result.memos.length ? (
            <div className="community-grid">
              {result.memos.map((memo) => (
                <article className="community-card" key={memo.memo_id}>
                  <div className="community-card-badges">
                    <span>{typeLabels[memo.memo_type]}</span>
                    {memo.technology_name && <span>{memo.technology_name}</span>}
                  </div>
                  <Link href={`/communaute/memos/${memo.memo_id}`}><h2>{memo.title}</h2></Link>
                  {memo.description && <p>{memo.description}</p>}
                  <div className="community-card-tags">
                    {memo.tags.slice(0, 4).map((tagItem) => <span key={tagItem.slug}>{tagItem.name}</span>)}
                  </div>
                  <footer>
                    {memo.author_username
                      ? <Link href={`/developpeurs/${encodeURIComponent(memo.author_username)}`}>{memo.author_name}</Link>
                      : <span>{memo.author_name}</span>}
                    <span>♥ {memo.like_count} · 💬 {memo.comment_count}</span>
                  </footer>
                </article>
              ))}
            </div>
          ) : (
            <section className="community-empty panel">
              <h2>Aucune publication trouvée</h2>
              <p>Essayez d’élargir votre recherche ou les filtres sélectionnés.</p>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

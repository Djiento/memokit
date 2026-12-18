import Link from "next/link";
import { ArrowRight, BookmarkPlus, BookOpen, BookmarkCheck, Code2, Command, FileCode2, Heart, Plus, Puzzle, Rss, Search, Sparkles, Star, Tags } from "lucide-react";

import { getAuthenticatedMemoContext } from "@/features/memos/server";

const memoTypes = [
  { value: "COMMAND", label: "Commandes", icon: Command, tone: "blue" },
  { value: "CODE", label: "Snippets de code", icon: Code2, tone: "violet" },
  { value: "CONFIGURATION", label: "Configurations", icon: FileCode2, tone: "amber" },
  { value: "PROCEDURE", label: "Procédures", icon: BookmarkPlus, tone: "green" },
  { value: "NOTE", label: "Notes", icon: FileCode2, tone: "blue" },
  { value: "SQL", label: "Requêtes SQL", icon: Code2, tone: "violet" },
  { value: "SHORTCUT", label: "Raccourcis", icon: Command, tone: "amber" },
] as const;

export default async function DashboardPage() {
  const { supabase, user } = await getAuthenticatedMemoContext();
  let displayName = "développeur";
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw new Error("Impossible de charger votre profil.");
  if (profile?.display_name) displayName = profile.display_name;

  const [totalResult, favoriteResult, modifiedResult, tagResult, viewedResult, ...typeResults] = await Promise.all([
    supabase.from("memos").select("id", { count: "exact", head: true }).eq("owner_id", user.id).is("deleted_at", null),
    supabase.rpc("search_user_memos", {
      p_query: null,
      p_type: null,
      p_category_id: null,
      p_technology_id: null,
      p_collection_id: null,
      p_visibility: null,
      p_tag_ids: [],
      p_favorites_only: true,
      p_created_from: null,
      p_created_to: null,
      p_updated_from: null,
      p_updated_to: null,
      p_sort: "favorited",
      p_direction: "desc",
    }, { count: "exact" }).range(0, 0),
    supabase
      .from("memos")
      .select("id, title, memo_type, updated_at")
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(5),
    supabase.from("tags").select("id", { count: "exact", head: true }).eq("owner_id", user.id),
    supabase.rpc("search_recent_memos", {
      p_query: null,
      p_type: null,
      p_category_id: null,
      p_technology_id: null,
    }, { count: "exact" }).range(0, 4),
    ...memoTypes.map(({ value }) =>
      supabase
        .from("memos")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .eq("memo_type", value)
        .is("deleted_at", null),
    ),
  ]);
  if (
    totalResult.error ||
    favoriteResult.error ||
    modifiedResult.error ||
    tagResult.error ||
    viewedResult.error ||
    typeResults.some((result) => result.error)
  ) {
    throw new Error("Impossible de charger les indicateurs du tableau de bord.");
  }
  const viewedIds = viewedResult.data.map((item) => item.memo_id);
  const viewedMemosResult = viewedIds.length
    ? await supabase
        .from("memos")
        .select("id, title, memo_type")
        .eq("owner_id", user.id)
        .is("deleted_at", null)
        .in("id", viewedIds)
    : { data: [], error: null };
  if (viewedMemosResult.error) throw new Error("Impossible de charger vos mémos récemment consultés.");
  const viewedMemoMap = new Map(viewedMemosResult.data.map((memo) => [memo.id, memo]));
  const viewedMemos = viewedResult.data.flatMap((view) => {
    const memo = viewedMemoMap.get(view.memo_id);
    return memo ? [{ ...memo, last_viewed_at: view.last_viewed_at }] : [];
  });
  const stats = [
    { label: "Mémos actifs", value: totalResult.count ?? 0, icon: FileCode2, tone: "blue" },
    ...memoTypes.map((type, index) => ({
      label: type.label,
      value: typeResults[index]?.count ?? 0,
      icon: type.icon,
      tone: type.tone,
    })),
    { label: "Favoris", value: favoriteResult.count ?? 0, icon: Heart, tone: "rose" },
    { label: "Tags", value: tagResult.count ?? 0, icon: Tags, tone: "green" },
  ];
  const summaryStats = stats.filter(({ label }) =>
    ["Mémos actifs", "Favoris", "Tags"].includes(label),
  );
  const detailedStats = stats.filter(({ label }) =>
    !["Mémos actifs", "Favoris", "Tags"].includes(label),
  );

  return (
    <div className="page-stack">
      <div className="page-heading dashboard-heading">
        <div><div className="eyebrow">VOTRE ESPACE PERSONNEL</div><h1>Bonjour, {displayName} <span className="wave">✳</span></h1><p>Retrouvez vos connaissances techniques au même endroit.</p></div>
        <Link className="button button-primary" href="/memos/nouveau"><Plus size={17} /> Nouveau mémo</Link>
      </div>
      <div className="stats-grid dashboard-desktop-stats">
        {stats.map(({ label, value, icon: Icon, tone }) => <article className="stat-card" key={label}><div className={`stat-icon ${tone}`}><Icon size={18} /></div><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-note">Données de votre compte</div></article>)}
      </div>
      <div className="dashboard-mobile-stats" aria-label="Indicateurs essentiels">
        {summaryStats.map(({ label, value, icon: Icon, tone }) => <article className="stat-card" key={label}><div className={`stat-icon ${tone}`}><Icon size={18} /></div><div className="stat-value">{value}</div><div className="stat-label">{label}</div></article>)}
      </div>
      <details className="dashboard-mobile-more-stats">
        <summary>Afficher les statistiques par type</summary>
        <div className="stats-grid">
          {detailedStats.map(({ label, value, icon: Icon, tone }) => <article className="stat-card" key={label}><div className={`stat-icon ${tone}`}><Icon size={18} /></div><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-note">Données de votre compte</div></article>)}
        </div>
      </details>
      <div className="dashboard-grid">
        <section className="panel recent-panel">
          <div className="section-heading"><div><h2>Récemment consultés</h2><p>Reprenez les derniers mémos ouverts.</p></div><Link className="text-link" href="/recents">Historique complet <ArrowRight size={14} /></Link></div>
          {viewedMemos.length ? (
            <div className="dashboard-recent-list">
              {viewedMemos.map((memo) => <Link href={`/memos/${memo.id}`} className="dashboard-recent-item" key={memo.id}>
                <span className="shortcut-icon blue"><FileCode2 size={16} /></span>
                <span><strong>{memo.title}</strong><small>{memo.memo_type} · consulté le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(memo.last_viewed_at))}</small></span>
                <ArrowRight size={14} />
              </Link>)}
            </div>
          ) : (
            <div className="recent-empty"><div className="recent-empty-art"><div className="art-paper"><span /><span /><span /></div><div className="art-sparkle"><Sparkles size={17} /></div></div><h3>Aucune consultation récente</h3><p>Ouvrez un mémo pour le retrouver rapidement ici.</p><Link className="button button-secondary" href="/memos"><Search size={15} /> Parcourir les mémos</Link></div>
          )}
          {modifiedResult.data.length > 0 && (
            <Link className="text-link dashboard-modified-link" href="/memos?sort=updated">Parcourir les mémos récemment modifiés <ArrowRight size={14} /></Link>
          )}
        </section>
        <section className="panel quick-panel"><div className="section-heading"><div><h2>Accès rapides</h2><p>Recherchez et organisez vos mémos.</p></div></div><div className="shortcut-list">
          <Link className="shortcut-row" href="/memos"><span className="shortcut-icon blue"><Search size={17} /></span><span className="shortcut-text"><strong>Recherche avancée</strong><small>Filtrer votre bibliothèque</small></span><ArrowRight size={15} className="shortcut-arrow" /></Link>
          <Link className="shortcut-row" href="/favoris"><span className="shortcut-icon amber"><Heart size={17} /></span><span className="shortcut-text"><strong>Favoris</strong><small>{favoriteResult.count ?? 0} mémo{favoriteResult.count === 1 ? "" : "s"}</small></span><ArrowRight size={15} className="shortcut-arrow" /></Link>
          <Link className="shortcut-row" href="/tags"><span className="shortcut-icon green"><Tags size={17} /></span><span className="shortcut-text"><strong>Gestion des tags</strong><small>{tagResult.count ?? 0} tag{tagResult.count === 1 ? "" : "s"}</small></span><ArrowRight size={15} className="shortcut-arrow" /></Link>
          <div className="dashboard-desktop-type-links">
            {memoTypes.map(({ value, label, icon: Icon, tone }) => <Link className="shortcut-row" href={`/memos?type=${value}`} key={value}><span className={`shortcut-icon ${tone}`}><Icon size={17} /></span><span className="shortcut-text"><strong>{label}</strong><small>Voir vos mémos</small></span><ArrowRight size={15} className="shortcut-arrow" /></Link>)}
          </div>
          <details className="dashboard-mobile-type-links">
            <summary>Parcourir par type de mémo</summary>
            <div className="shortcut-list">
              {memoTypes.map(({ value, label, icon: Icon, tone }) => <Link className="shortcut-row" href={`/memos?type=${value}`} key={value}><span className={`shortcut-icon ${tone}`}><Icon size={17} /></span><span className="shortcut-text"><strong>{label}</strong><small>Voir vos mémos</small></span><ArrowRight size={15} className="shortcut-arrow" /></Link>)}
            </div>
          </details>
        </div><div className="quick-footer"><span>Votre savoir, bien organisé.</span><span className="footer-sparkle">✳</span></div></section>
      </div>
      <section className="panel resource-shortcuts">
        <div className="section-heading"><div><h2>Bibliothèque technologique</h2><p>Découvrez et organisez vos outils de développement.</p></div></div>
        <div className="resource-shortcut-grid">
          <Link className="resource-shortcut" href="/bibliotheque"><span className="shortcut-icon blue"><BookOpen size={16} /></span><span><strong>Bibliothèque</strong><small>Explorer les ressources</small></span></Link>
          <Link className="resource-shortcut" href="/ma-bibliotheque"><span className="shortcut-icon violet"><BookmarkCheck size={16} /></span><span><strong>Ma bibliothèque</strong><small>Statuts et notes privées</small></span></Link>
          <Link className="resource-shortcut" href="/plugins"><span className="shortcut-icon amber"><Puzzle size={16} /></span><span><strong>Plugins</strong><small>Extensions et plugins</small></span></Link>
          <Link className="resource-shortcut" href="/nouveautes"><span className="shortcut-icon green"><Rss size={16} /></span><span><strong>Nouveautés</strong><small>Veille des ressources suivies</small></span></Link>
          <Link className="resource-shortcut" href="/ma-bibliotheque?favorites=true"><span className="shortcut-icon amber"><Star size={16} /></span><span><strong>Favoris</strong><small>Mes ressources favorites</small></span></Link>
        </div>
      </section>
      <div className="getting-started"><div className="getting-icon"><Sparkles size={18} /></div><div><strong>Un espace à vous, pensé pour vous</strong><p>Vos mémos restent associés à votre compte et protégés par les politiques RLS.</p></div><Link href="/memos/nouveau" className="text-link">Créer un mémo <ArrowRight size={14} /></Link></div>
    </div>
  );
}

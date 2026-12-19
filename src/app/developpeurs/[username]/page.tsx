import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { getPublicProfile } from "@/features/community/server";

export const dynamic = "force-dynamic";

export default async function PublicDeveloperPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  if (!z.string().trim().regex(/^[A-Za-z0-9_]{3,30}$/).safeParse(username).success) notFound();
  const profile = await getPublicProfile(username);
  if (!profile) notFound();

  return (
    <main className="community-shell">
      <header className="community-header">
        <Link className="brand community-brand" href="/"><span>MemoKit</span></Link>
        <nav aria-label="Navigation communautaire">
          <Link href="/communaute">Communauté</Link>
          <Link href="/dashboard">Mon espace</Link>
        </nav>
      </header>
      <div className="community-profile">
        <section className="community-profile-header">
          <div className="community-profile-avatar">{profile.display_name.slice(0, 1).toUpperCase()}</div>
          <div>
            <h1>{profile.display_name}</h1>
            <p>@{profile.username}</p>
            {profile.bio && <p>{profile.bio}</p>}
            {profile.created_at && <small>Membre depuis {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(profile.created_at))}</small>}
          </div>
        </section>
        <section>
          <h2>Publications · {profile.publications.length}</h2>
          {profile.publications.length ? (
            <div className="community-grid">
              {profile.publications.map((memo) => (
                <article className="community-card" key={memo.id}>
                  <Link href={`/communaute/memos/${memo.id}`}><h3>{memo.title}</h3></Link>
                  {memo.description && <p>{memo.description}</p>}
                  <footer><span>{memo.memo_type}</span><time dateTime={memo.published_at}>Publié le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(memo.published_at))}</time></footer>
                </article>
              ))}
            </div>
          ) : <p className="community-empty">Aucune publication publique.</p>}
        </section>
      </div>
    </main>
  );
}

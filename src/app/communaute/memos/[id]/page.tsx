import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { getCommunityComments, getPublicMemo, getUnlistedMemo } from "@/features/community/server";
import { CommunityInteractions } from "@/features/community/community-interactions";
import { CopyButton } from "@/features/memos/copy-button";
import { MemoContentDisplay } from "@/features/memos/memo-content";

export const dynamic = "force-dynamic";

export default async function PublicMemoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ share?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();

  const memo = query.share
    ? await getUnlistedMemo(id, query.share)
    : await getPublicMemo(id);
  if (!memo) notFound();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const currentUserId = auth.user?.id ?? null;
  let initialLiked = false;
  let initialSaved = false;
  if (currentUserId && !memo.unlisted) {
    const [likeResult, savedResult] = await Promise.all([
      supabase.from("memo_likes").select("memo_id").eq("memo_id", id).eq("user_id", currentUserId).maybeSingle(),
      supabase.from("community_saved_memos").select("memo_id").eq("memo_id", id).eq("user_id", currentUserId).maybeSingle(),
    ]);
    initialLiked = Boolean(likeResult.data);
    initialSaved = Boolean(savedResult.data);
  }
  const comments = memo.unlisted ? [] : await getCommunityComments(id);

  return (
    <main className="community-shell">
      <header className="community-header">
        <Link className="brand community-brand" href="/"><span>MemoKit</span></Link>
        <nav aria-label="Navigation communautaire">
          <Link href="/communaute">Communauté</Link>
          <Link href="/dashboard">Mon espace</Link>
        </nav>
      </header>
      <div className="community-detail">
        <Link className="community-back" href="/communaute">← Retour à la communauté</Link>
        <article className="community-detail-card">
          <header>
            <div className="community-detail-badges">
              <span>{memo.memo_type}</span>
              {memo.technology && <span>{memo.technology.name}</span>}
              {memo.category && <span>{memo.category.name}</span>}
            </div>
            <h1>{memo.title}</h1>
            {memo.description && <p className="community-detail-description">{memo.description}</p>}
            <div className="community-author">
              {memo.author_username
                ? <Link href={`/developpeurs/${encodeURIComponent(memo.author_username)}`}>{memo.author_name}</Link>
                : <span>{memo.author_name ?? "Contributeur MemoKit"}</span>}
              {memo.published_at && <time dateTime={memo.published_at}>Publié le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(memo.published_at))}</time>}
              <time dateTime={memo.updated_at}>Mis à jour le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(memo.updated_at))}</time>
            </div>
          </header>
          {memo.tags.length > 0 && (
            <div className="community-detail-tags">
              {memo.tags.map((tag) => <span key={tag.slug}>{tag.name}</span>)}
            </div>
          )}
          <section className="community-memo-content">
            <CopyButton content={memo.content} />
            <MemoContentDisplay memoType={memo.memo_type} content={memo.content} codeLanguage={memo.code_language} />
          </section>
        </article>
        <CommunityInteractions
          memoId={memo.id}
          initialLiked={initialLiked}
          initialSaved={initialSaved}
          likeCount={memo.like_count ?? 0}
          comments={comments}
          canInteract={Boolean(currentUserId)}
          unlisted={Boolean(memo.unlisted)}
        />
      </div>
    </main>
  );
}

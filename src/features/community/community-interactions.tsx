"use client";

import { useState, useTransition } from "react";
import { Heart, Bookmark, MessageSquare, Flag } from "lucide-react";

import {
  addCommunityComment,
  deleteCommunityComment,
  reportCommunityContent,
  toggleCommunityLike,
  toggleCommunitySaved,
  updateCommunityComment,
} from "@/app/actions/community";
import type { CommunityComment } from "./types";

export function CommunityInteractions({
  memoId,
  initialLiked,
  initialSaved,
  likeCount,
  comments,
  canInteract,
  unlisted,
}: {
  memoId: string;
  initialLiked: boolean;
  initialSaved: boolean;
  likeCount: number;
  comments: CommunityComment[];
  canInteract: boolean;
  unlisted: boolean;
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [saved, setSaved] = useState(initialSaved);
  const [likes, setLikes] = useState(likeCount);
  const [commentList, setCommentList] = useState(comments);
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function requireConnection(action: () => void) {
    if (!navigator.onLine) {
      setMessage("Cette interaction nécessite une connexion Internet.");
      return;
    }
    action();
  }

  function like() {
    requireConnection(() => startTransition(async () => {
      const result = await toggleCommunityLike(memoId);
      if (!result.ok) setMessage(result.message ?? "Une erreur est survenue.");
      else if (typeof result.data === "object" && result.data !== null) {
        const data = result.data as { liked: boolean; like_count: number };
        setLiked(data.liked);
        setLikes(data.like_count);
      }
    }));
  }

  function save() {
    requireConnection(() => startTransition(async () => {
      const result = await toggleCommunitySaved(memoId);
      if (!result.ok) setMessage(result.message ?? "Une erreur est survenue.");
      else if (typeof result.data === "object" && result.data !== null) {
        setSaved((result.data as { saved: boolean }).saved);
      }
    }));
  }

  function submitComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    requireConnection(() => startTransition(async () => {
      const result = await addCommunityComment({ memoId, body });
      if (!result.ok) setMessage(result.message);
      else {
        setBody("");
        setMessage(result.message ?? "Commentaire publié.");
        window.location.reload();
      }
    }));
  }

  async function removeComment(commentId: string) {
    if (!window.confirm("Supprimer définitivement ce commentaire ?")) return;
    const result = await deleteCommunityComment(commentId);
    if (!result.ok) setMessage(result.message);
    else setCommentList((items) => items.filter((item) => item.comment_id !== commentId));
  }

  async function reportComment(commentId: string) {
    const description = window.prompt("Précisez éventuellement le problème (facultatif)")?.trim() || null;
    const result = await reportCommunityContent({
      memoId: null,
      commentId,
      reportType: "AUTRE",
      description,
    });
    setMessage(result.message);
  }

  async function reportMemo() {
    const description = window.prompt("Précisez éventuellement le problème (facultatif)")?.trim() || null;
    const result = await reportCommunityContent({
      memoId,
      commentId: null,
      reportType: "AUTRE",
      description,
    });
    setMessage(result.message);
  }

  if (unlisted) {
    return <p className="community-status">Ce lien donne accès à ce mémo sans répertorier sa publication. Les interactions communautaires sont réservées aux mémos publics.</p>;
  }

  return (
    <section className="community-interactions" aria-label="Interactions communautaires">
      <div className="community-action-row">
        <button className={`button button-secondary ${liked ? "is-active" : ""}`} type="button" onClick={like} disabled={pending}>
          <Heart size={16} fill={liked ? "currentColor" : "none"} /> {liked ? "Aimé" : "Aimer"} · {likes}
        </button>
        <button className={`button button-secondary ${saved ? "is-active" : ""}`} type="button" onClick={save} disabled={pending}>
          <Bookmark size={16} fill={saved ? "currentColor" : "none"} /> {saved ? "Enregistré" : "Favori"}
        </button>
        <button className="button button-secondary" type="button" onClick={reportMemo}>
          <Flag size={16} /> Signaler
        </button>
      </div>
      {message && <p className="community-status" role="status">{message}</p>}

      <div className="community-comments">
        <h2><MessageSquare size={18} /> Commentaires · {commentList.length}</h2>
        {canInteract ? (
          <form onSubmit={submitComment} className="community-comment-form">
            <label htmlFor="community-comment">Ajouter un commentaire</label>
            <textarea id="community-comment" value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={4} required />
            <button className="button button-primary" type="submit" disabled={pending || !body.trim()}>
              Publier
            </button>
          </form>
        ) : (
          <p className="community-status">Connectez-vous pour ajouter un commentaire.</p>
        )}
        <div className="community-comment-list">
          {commentList.map((comment) => (
            <article className="community-comment" key={comment.comment_id}>
              <div className="community-comment-meta">
                {comment.author_username
                  ? <a href={`/developpeurs/${encodeURIComponent(comment.author_username)}`}>{comment.author_name}</a>
                  : <strong>{comment.author_name}</strong>}
                <time dateTime={comment.created_at}>
                  {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(comment.created_at))}
                </time>
              </div>
              <p>{comment.body}</p>
              <div className="community-comment-actions">
                {comment.is_mine && (
                  <>
                    <button type="button" onClick={async () => {
                      const next = window.prompt("Modifier le commentaire", comment.body)?.trim();
                      if (!next) return;
                      const result = await updateCommunityComment({ commentId: comment.comment_id, body: next });
                      if (!result.ok) setMessage(result.message);
                      else setCommentList((items) => items.map((item) => item.comment_id === comment.comment_id ? { ...item, body: next } : item));
                    }}>Modifier</button>
                    <button type="button" onClick={() => void removeComment(comment.comment_id)}>Supprimer</button>
                  </>
                )}
                {canInteract && <button type="button" onClick={() => void reportComment(comment.comment_id)}>Signaler</button>}
              </div>
            </article>
          ))}
          {!commentList.length && <p className="community-empty">Aucun commentaire pour le moment.</p>}
        </div>
      </div>
    </section>
  );
}

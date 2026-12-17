"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, FileCode2 } from "lucide-react";

import { FavoriteButton } from "@/features/memos/memo-actions";
import { Pagination } from "@/features/memos/pagination";
import type { MemoCard, MemoOptions } from "@/features/memos/types";
import { MemoOptionsSnapshot, MemoRowsSnapshot } from "@/features/offline/memo-snapshot";

const typeLabels: Record<MemoCard["memo_type"], string> = {
  COMMAND: "Commande",
  CODE: "Code",
  CONFIGURATION: "Configuration",
  PROCEDURE: "Procédure",
  NOTE: "Note",
  SQL: "SQL",
  SHORTCUT: "Raccourci",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(value));
}

export function MemoList({
  ownerId,
  options,
  cards,
  count,
  page,
  pageSize,
  searchParams,
  basePath = "/memos",
  emptyTitle = "Aucun mémo trouvé",
  emptyDescription = "Essayez d’ajuster les filtres ou créez votre premier mémo.",
  emptyActionHref = "/memos/nouveau",
  emptyActionLabel = "Créer un mémo",
  recentlyViewedAt,
}: {
  ownerId: string;
  options: MemoOptions;
  cards: MemoCard[];
  count: number;
  page: number;
  pageSize: number;
  searchParams: Record<string, string | string[] | undefined>;
  basePath?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionHref?: string;
  emptyActionLabel?: string;
  recentlyViewedAt?: Record<string, string>;
}) {
  const [view, setView] = useState<"grid" | "list">("grid");

  return (
    <>
      <MemoOptionsSnapshot ownerId={ownerId} options={options} />
      <MemoRowsSnapshot ownerId={ownerId} memos={cards} />
      <div className="memo-list-toolbar">
        <span>{count} mémo{count === 1 ? "" : "s"}</span>
        <div className="memo-view-switch" aria-label="Mode d’affichage">
          <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")}>Grille</button>
          <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>Liste</button>
        </div>
      </div>
      {cards.length ? (
        <div className={`memo-card-grid ${view === "list" ? "memo-card-list" : ""}`}>
          {cards.map((memo) => (
            <article className="panel memo-card" key={memo.id}>
              <div className="memo-card-top">
                <span className="memo-type-badge"><FileCode2 size={13} />{typeLabels[memo.memo_type]}</span>
                <FavoriteButton memoId={memo.id} ownerId={ownerId} active={memo.isFavorite} />
              </div>
              <Link href={`/memos/${memo.id}`} className="memo-card-title">
                <h2>{memo.title}</h2><ArrowUpRight size={15} />
              </Link>
              {memo.description && <p className="memo-card-description">{memo.description}</p>}
              <div className="memo-card-meta">
                <span>{memo.category?.name ?? "Sans catégorie"}</span>
                <span>{memo.technology?.name ?? "Technologie"}</span>
                {memo.collection && <span>{memo.collection.name}</span>}
              </div>
              {memo.tags.length > 0 && (
                <div className="memo-tags">{memo.tags.map((tag) => (
                  <Link
                    className="memo-tag-chip"
                    href={`/memos?tag=${encodeURIComponent(tag.id)}`}
                    key={tag.id}
                    style={tag.color ? { borderColor: tag.color, color: tag.color } : undefined}
                  >
                    {tag.name}
                  </Link>
                ))}</div>
              )}
              <footer className="memo-card-footer">
                <span>{memo.visibility === "PRIVATE" ? "Privé" : memo.visibility === "UNLISTED" ? "Non répertorié" : "Public"}</span>
                <span>
                  {recentlyViewedAt?.[memo.id]
                    ? `Consulté ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(recentlyViewedAt[memo.id]))}`
                    : `Modifié ${formatDate(memo.updated_at)}`}
                </span>
              </footer>
            </article>
          ))}
        </div>
      ) : (
        <section className="panel empty-panel">
          <div className="empty-state">
            <span className="empty-icon"><FileCode2 size={22} /></span>
            <h3>{emptyTitle}</h3>
            <p>{emptyDescription}</p>
            <Link className="button button-primary" href={emptyActionHref}>{emptyActionLabel}</Link>
          </div>
        </section>
      )}
      <Pagination basePath={basePath} count={count} page={page} pageSize={pageSize} searchParams={searchParams} />
    </>
  );
}

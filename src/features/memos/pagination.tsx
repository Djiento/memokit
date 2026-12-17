import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronsLeft, ChevronsRight } from "lucide-react";

import { getPageCount, getPageWindow, getResultRange } from "@/features/memos/pagination-utils";

type SearchParams = Record<string, string | string[] | undefined>;

export function Pagination({
  basePath,
  count,
  page,
  pageSize,
  searchParams,
}: {
  basePath: string;
  count: number;
  page: number;
  pageSize: number;
  searchParams: SearchParams;
}) {
  if (count === 0) return null;
  const pageCount = getPageCount(count, pageSize);
  const { first: firstPage, last: lastPage } = getPageWindow(page, pageCount);
  const { start, end } = getResultRange(page, pageSize, count);

  function pageUrl(targetPage: number) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      if (key === "page") continue;
      if (typeof value === "string" && value) params.append(key, value);
      else if (Array.isArray(value)) {
        for (const item of value) if (item) params.append(key, item);
      }
    }
    params.set("page", String(targetPage));
    return `${basePath}?${params.toString()}`;
  }

  return (
    <nav className="memo-pagination" aria-label="Pagination">
      <div className="memo-pagination-summary">
        <span>Affichage de {start} à {end} sur {count} résultat{count === 1 ? "" : "s"}.</span>
        <span>Page {page} sur {pageCount}.</span>
      </div>
      <div className="memo-pagination-controls">
        {page > 1 ? (
          <Link className="button button-secondary button-small memo-pagination-edge" href={pageUrl(1)} aria-label="Première page">
            <ChevronsLeft size={14} /><span>Première</span>
          </Link>
        ) : <span className="button button-secondary button-small memo-pagination-edge" aria-disabled="true"><ChevronsLeft size={14} /><span>Première</span></span>}
        {page > 1 ? (
          <Link className="button button-secondary button-small" href={pageUrl(page - 1)} aria-label="Page précédente"><ArrowLeft size={14} /><span>Précédent</span></Link>
        ) : <span className="button button-secondary button-small" aria-disabled="true"><ArrowLeft size={14} /><span>Précédent</span></span>}
        <div className="memo-pagination-pages">
          {firstPage > 1 && <span aria-hidden="true">…</span>}
          {Array.from({ length: lastPage - firstPage + 1 }, (_, index) => firstPage + index).map((number) =>
            number === page
              ? <span className="memo-page-number is-current" aria-current="page" key={number}>{number}</span>
              : <Link className="memo-page-number" href={pageUrl(number)} key={number} aria-label={`Page ${number}`}>{number}</Link>,
          )}
          {lastPage < pageCount && <span aria-hidden="true">…</span>}
        </div>
        {page < pageCount ? (
          <Link className="button button-secondary button-small" href={pageUrl(page + 1)} aria-label="Page suivante"><span>Suivant</span><ArrowRight size={14} /></Link>
        ) : <span className="button button-secondary button-small" aria-disabled="true"><span>Suivant</span><ArrowRight size={14} /></span>}
        {page < pageCount ? (
          <Link className="button button-secondary button-small memo-pagination-edge" href={pageUrl(pageCount)} aria-label="Dernière page">
            <span>Dernière</span><ChevronsRight size={14} />
          </Link>
        ) : <span className="button button-secondary button-small memo-pagination-edge" aria-disabled="true"><span>Dernière</span><ChevronsRight size={14} /></span>}
      </div>
    </nav>
  );
}

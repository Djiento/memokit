export function getPageCount(count: number, pageSize: number) {
  return Math.max(1, Math.ceil(count / pageSize));
}

export function getEffectivePage(requestedPage: number, count: number, pageSize: number) {
  return count > 0 ? Math.min(requestedPage, getPageCount(count, pageSize)) : 1;
}

export function getPageWindow(page: number, pageCount: number, maxVisible = 5) {
  const safePageCount = Math.max(1, pageCount);
  const visibleCount = Math.max(1, maxVisible);
  const first = Math.max(1, Math.min(page - Math.floor(visibleCount / 2), safePageCount - visibleCount + 1));
  return { first, last: Math.min(safePageCount, first + visibleCount - 1) };
}

export function getResultRange(page: number, pageSize: number, count: number) {
  if (count === 0) return { start: 0, end: 0 };
  return {
    start: (page - 1) * pageSize + 1,
    end: Math.min(page * pageSize, count),
  };
}

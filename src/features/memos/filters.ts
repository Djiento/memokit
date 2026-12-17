import type { MemoFilters } from "@/features/memos/types";
import type { Database } from "@/types/database.types";

type SearchParams = Record<string, string | string[] | undefined>;

function isMemoType(value: string | undefined): value is Database["public"]["Enums"]["memo_type"] {
  return ["COMMAND", "CODE", "CONFIGURATION", "PROCEDURE", "NOTE", "SQL", "SHORTCUT"].includes(
    value ?? "",
  );
}

function isVisibility(
  value: string | undefined,
): value is Database["public"]["Enums"]["memo_visibility"] {
  return ["PRIVATE", "UNLISTED", "PUBLIC"].includes(value ?? "");
}

function uuidValue(value: string | undefined) {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : undefined;
}

function dateValue(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value
    ? undefined
    : value;
}

export function parseMemoFilters(searchParams: SearchParams): MemoFilters {
  const single = (key: string) => {
    const value = searchParams[key];
    return typeof value === "string" ? value : undefined;
  };
  const multiple = (key: string) => {
    const value = searchParams[key];
    return typeof value === "string" ? [value] : value ?? [];
  };
  const sortValue = single("sort");
  const typeValue = single("type");
  const visibilityValue = single("visibility");
  const pageValue = Number(single("page") ?? 1);
  const tagValues = [...multiple("tag"), ...multiple("tags")];
  const sort = ["created", "title", "favorited", "viewed"].includes(sortValue ?? "")
    ? sortValue as NonNullable<MemoFilters["sort"]>
    : "updated";

  return {
    q: single("q")?.slice(0, 100),
    type: isMemoType(typeValue) ? typeValue : undefined,
    category: uuidValue(single("category")),
    technology: uuidValue(single("technology")),
    collection: uuidValue(single("collection")),
    visibility: isVisibility(visibilityValue) ? visibilityValue : undefined,
    tags: [...new Set(tagValues.map(uuidValue).filter((tag): tag is string => Boolean(tag)))],
    favoritesOnly: single("favorite") === "true",
    createdFrom: dateValue(single("createdFrom")),
    createdTo: dateValue(single("createdTo")),
    updatedFrom: dateValue(single("updatedFrom")),
    updatedTo: dateValue(single("updatedTo")),
    sort,
    direction: single("direction") === "asc" ? "asc" : "desc",
    page: Number.isInteger(pageValue) && pageValue > 0 ? Math.min(pageValue, 10000) : 1,
  };
}

import { z } from "zod";

import { resourceStatuses, resourceTypes } from "@/features/resources/types";
import type { ResourceFilters } from "@/features/resources/types";

type SearchParams = Record<string, string | string[] | undefined>;

const querySchema = z.object({
  q: z.string().trim().max(120).default(""),
  publisher: z.string().trim().max(160).default(""),
  type: z.union([z.enum(resourceTypes), z.literal("")]).optional().transform((value) => value || undefined),
  category: z.union([z.uuid(), z.literal("")]).optional().transform((value) => value || undefined),
  status: z.union([z.enum(resourceStatuses), z.literal("")]).optional().transform((value) => value || undefined),
  source: z.enum(["official", "personal", "all"]).default("official"),
  favorites: z.enum(["true", "false"]).default("false"),
  tracking: z.enum(["all", "followed", "unfollowed"]).default("all"),
  sort: z.enum(["updated", "recent", "name"]).default("updated"),
  page: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(10000)).default(1),
});

const updateQuerySchema = z.object({
  resource: z.union([z.uuid(), z.literal("")]).optional().transform((value) => value || undefined),
  status: z.enum(["unread", "read"]).default("unread"),
  page: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(10000)).default(1),
});

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function parseResourceFilters(params: SearchParams): { filters: ResourceFilters; error: string | null } {
  const parsed = querySchema.safeParse({
    q: firstParam(params.q) ?? "",
    publisher: firstParam(params.publisher) ?? "",
    type: firstParam(params.type),
    category: firstParam(params.category),
    status: firstParam(params.status),
    source: firstParam(params.source) ?? "official",
    favorites: firstParam(params.favorites) ?? "false",
    tracking: firstParam(params.tracking) ?? "all",
    sort: firstParam(params.sort) ?? "updated",
    page: firstParam(params.page) ?? "1",
  });

  if (!parsed.success) {
    return {
      filters: {
        q: "",
        publisher: "",
        source: "official",
        favoritesOnly: false,
        tracking: "all",
        sort: "updated",
        page: 1,
      },
      error: "Un ou plusieurs filtres sont invalides. Les filtres par défaut sont affichés.",
    };
  }

  return {
    filters: {
      q: parsed.data.q,
      publisher: parsed.data.publisher,
      type: parsed.data.type,
      category: parsed.data.category,
      status: parsed.data.status,
      source: parsed.data.source,
      favoritesOnly: parsed.data.favorites === "true",
      tracking: parsed.data.tracking,
      sort: parsed.data.sort,
      page: parsed.data.page,
    },
    error: null,
  };
}

export function parseResourceUpdateFilters(params: SearchParams) {
  const parsed = updateQuerySchema.safeParse({
    resource: firstParam(params.resource),
    status: firstParam(params.status) ?? "unread",
    page: firstParam(params.page) ?? "1",
  });
  if (!parsed.success) {
    return {
      filters: { page: 1, resource: undefined as string | undefined, status: "unread" as const },
      error: "Le filtre de nouveauté est invalide. Les nouveautés non consultées sont affichées.",
    };
  }
  return { filters: parsed.data, error: null };
}

import type { Database } from "@/types/database.types";

export type Memo = Database["public"]["Tables"]["memos"]["Row"];
export type MemoType = Database["public"]["Enums"]["memo_type"];
export type MemoVisibility = Database["public"]["Enums"]["memo_visibility"];

export type MemoCategory = Pick<
  Database["public"]["Tables"]["categories"]["Row"],
  "id" | "name" | "owner_id"
>;

export type MemoTechnology = Pick<
  Database["public"]["Tables"]["technologies"]["Row"],
  "id" | "name" | "category_id" | "owner_id"
>;

export type MemoCollection = Pick<
  Database["public"]["Tables"]["collections"]["Row"],
  "id" | "name" | "technology_id"
>;

export type MemoTag = Pick<Database["public"]["Tables"]["tags"]["Row"], "id" | "name" | "slug" | "color">;

export type MemoOptions = {
  categories: MemoCategory[];
  technologies: MemoTechnology[];
  collections: MemoCollection[];
  tags: MemoTag[];
};

export type MemoCard = Memo & {
  technology: MemoTechnology | null;
  category: MemoCategory | null;
  collection: MemoCollection | null;
  tags: MemoTag[];
  isFavorite: boolean;
};

export type MemoFilters = {
  q?: string;
  type?: MemoType;
  category?: string;
  technology?: string;
  collection?: string;
  visibility?: MemoVisibility;
  tags: string[];
  favoritesOnly: boolean;
  createdFrom?: string;
  createdTo?: string;
  updatedFrom?: string;
  updatedTo?: string;
  sort?: "updated" | "created" | "title" | "favorited" | "viewed";
  direction?: "asc" | "desc";
  page?: number;
};

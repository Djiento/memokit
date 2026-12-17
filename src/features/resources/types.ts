import type { Database } from "@/types/database.types";

export const resourceTypes = [
  "LIBRARY",
  "FRAMEWORK",
  "PLUGIN",
  "EXTENSION",
  "TOOL",
  "SERVICE",
  "API",
  "AI_TOOL",
  "OTHER",
] as const;

export const resourceStatuses = [
  "WANT_TO_TRY",
  "TESTING",
  "TESTED",
  "USING",
  "ARCHIVED",
  "DISMISSED",
] as const;

export const resourceIconKeys = [
  "Boxes",
  "BrainCircuit",
  "Braces",
  "Code2",
  "Container",
  "Database",
  "FileCode2",
  "FlaskConical",
  "FolderKanban",
  "GitBranch",
  "Layers3",
  "Paintbrush",
  "PanelsTopLeft",
  "Puzzle",
  "Server",
  "ShieldCheck",
  "Smartphone",
  "Terminal",
  "Wind",
  "Wrench",
] as const;

export const resourceTypeLabels: Record<Database["public"]["Enums"]["developer_resource_type"], string> = {
  LIBRARY: "Bibliothèque",
  FRAMEWORK: "Framework",
  PLUGIN: "Plugin",
  EXTENSION: "Extension",
  TOOL: "Outil",
  SERVICE: "Service",
  API: "API",
  AI_TOOL: "Outil IA",
  OTHER: "Autre",
};

export const resourceStatusLabels: Record<Database["public"]["Enums"]["user_resource_status"], string> = {
  WANT_TO_TRY: "À essayer",
  TESTING: "En test",
  TESTED: "Testé",
  USING: "Utilisé",
  ARCHIVED: "Archivé",
  DISMISSED: "Écarté",
};

export type ResourceType = Database["public"]["Enums"]["developer_resource_type"];
export type ResourceStatus = Database["public"]["Enums"]["user_resource_status"];
export type ResourceSearchRow = Database["public"]["Functions"]["search_developer_resources"]["Returns"][number];
export type ResourceCategoryOption = Pick<
  Database["public"]["Tables"]["developer_resource_categories"]["Row"],
  "id" | "name" | "owner_id"
>;
export type ResourceRecord = Database["public"]["Tables"]["developer_resources"]["Row"];

export type ResourceFilters = {
  q: string;
  publisher: string;
  type?: ResourceType;
  category?: string;
  status?: ResourceStatus;
  source: "official" | "personal" | "all";
  favoritesOnly: boolean;
  tracking: "all" | "followed" | "unfollowed";
  sort: "updated" | "recent" | "name";
  page: number;
};

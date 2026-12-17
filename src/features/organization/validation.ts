import { z } from "zod";

export const iconKeys = [
  "Boxes",
  "BrainCircuit",
  "Braces",
  "Code2",
  "Container",
  "Database",
  "FileCode2",
  "FolderKanban",
  "GitBranch",
  "Layers3",
  "Paintbrush",
  "PanelsTopLeft",
  "Server",
  "ShieldCheck",
  "Smartphone",
  "Terminal",
  "Wind",
  "Wrench",
] as const;

const optionalColor = z.union([
  z.literal(""),
  z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Choisissez une couleur hexadécimale valide."),
]).default("");

const optionalId = z.union([z.literal(""), z.uuid()]).default("");

export const categorySchema = z.object({
  id: optionalId,
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(80),
  description: z.string().trim().max(500).default(""),
  iconKey: z.enum(iconKeys).or(z.literal("")).default(""),
  color: optionalColor,
  position: z.coerce.number().int().min(0).max(100000),
});

export const technologySchema = z.object({
  id: optionalId,
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(100),
  categoryId: z.uuid("Sélectionnez une catégorie."),
  description: z.string().trim().max(1000).default(""),
  iconKey: z.enum(iconKeys).or(z.literal("")).default(""),
  color: optionalColor,
  position: z.coerce.number().int().min(0).max(100000),
});

export const collectionSchema = z.object({
  id: optionalId,
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(100),
  technologyId: z.uuid("Sélectionnez une technologie."),
  description: z.string().trim().max(1000).default(""),
  iconKey: z.enum(iconKeys).or(z.literal("")).default(""),
  position: z.coerce.number().int().min(0).max(100000),
});

export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

import { z } from "zod";

const optionalColor = z.union([
  z.literal(""),
  z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Choisissez une couleur hexadécimale valide."),
]).default("");

export const tagSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]).default(""),
  name: z.string().trim().min(1, "Le nom du tag est obligatoire.").max(50),
  color: optionalColor,
});

export function slugifyTag(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

import { z } from "zod";

import type { Database } from "@/types/database.types";

export const memoSchema = z.object({
  title: z.string().trim().min(1, "Le titre est obligatoire.").max(200),
  description: z.string().trim().max(2000).optional().default(""),
  memoType: z.enum([
    "COMMAND",
    "CODE",
    "CONFIGURATION",
    "PROCEDURE",
    "NOTE",
    "SQL",
    "SHORTCUT",
  ]),
  content: z.string().min(1, "Le contenu est obligatoire."),
  codeLanguage: z.string().trim().max(80).optional().default(""),
  categoryId: z.string().uuid("Sélectionnez une catégorie."),
  technologyId: z.string().uuid("Sélectionnez une technologie."),
  collectionId: z.union([z.literal(""), z.string().uuid()]).optional().default(""),
  visibility: z.enum(["PRIVATE", "UNLISTED", "PUBLIC"]),
  tags: z.string().max(1000).optional().default(""),
});

export type MemoFormValues = z.input<typeof memoSchema>;
export type MemoFormState = {
  errors?: Record<string, string[]>;
  message?: string;
};

export type MemoTypeValue = Database["public"]["Enums"]["memo_type"];
export type MemoVisibilityValue = Database["public"]["Enums"]["memo_visibility"];

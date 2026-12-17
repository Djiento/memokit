import { z } from "zod";

export const userPreferencesSchema = z.object({
  theme: z.enum(["SYSTEM", "LIGHT", "DARK"]),
  language: z.literal("fr"),
  density: z.enum(["comfortable", "compact"]),
  interfaceTextSize: z.enum(["small", "normal", "large"]),
  editorFontSize: z.union([
    z.literal(12),
    z.literal(13),
    z.literal(14),
    z.literal(15),
    z.literal(16),
    z.literal(18),
    z.literal(20),
  ]),
  editorTheme: z.enum(["system", "light", "dark"]),
  editorLineNumbers: z.boolean(),
  editorWordWrap: z.boolean(),
  editorIndentSize: z.union([z.literal(2), z.literal(4)]),
  editorPreview: z.boolean(),
});

export type UserPreferences = z.infer<typeof userPreferencesSchema>;

export const defaultUserPreferences: UserPreferences = {
  theme: "SYSTEM",
  language: "fr",
  density: "comfortable",
  interfaceTextSize: "normal",
  editorFontSize: 16,
  editorTheme: "system",
  editorLineNumbers: true,
  editorWordWrap: false,
  editorIndentSize: 2,
  editorPreview: true,
};

export function decodeUserPreferences(
  theme: string,
  language: string,
  stored: unknown,
): { preferences: UserPreferences; valid: boolean } {
  const saved = typeof stored === "object" && stored !== null && !Array.isArray(stored)
    ? stored
    : {};
  const parsed = userPreferencesSchema.safeParse({
    ...defaultUserPreferences,
    ...saved,
    theme,
    language,
  });

  return parsed.success
    ? { preferences: parsed.data, valid: true }
    : { preferences: defaultUserPreferences, valid: false };
}

export function preferencesForStorage(preferences: UserPreferences) {
  return {
    density: preferences.density,
    interfaceTextSize: preferences.interfaceTextSize,
    editorFontSize: preferences.editorFontSize,
    editorTheme: preferences.editorTheme,
    editorLineNumbers: preferences.editorLineNumbers,
    editorWordWrap: preferences.editorWordWrap,
    editorIndentSize: preferences.editorIndentSize,
    editorPreview: preferences.editorPreview,
  };
}

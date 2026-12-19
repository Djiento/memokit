"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { updatePasswordSchema } from "@/features/auth/validations";
import { preferencesForStorage, userPreferencesSchema } from "@/features/settings/preferences";
import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getSiteOrigin } from "@/lib/site-url";

export type SettingsActionState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string[]>;
};

const profileSchema = z.object({
  displayName: z.string().trim().min(2, "Le nom doit contenir au moins 2 caractères.").max(100),
  username: z.string().trim()
    .transform((value) => value || null)
    .pipe(z.union([
      z.null(),
      z.string().regex(/^[A-Za-z0-9_]{3,30}$/, "Le nom d’utilisateur doit contenir 3 à 30 lettres, chiffres ou tirets bas."),
    ])),
  bio: z.string().trim().max(500, "La biographie ne peut pas dépasser 500 caractères."),
  publicProfileEnabled: z.enum(["on", "off"]).transform((value) => value === "on").optional(),
  publicJoinDate: z.enum(["on", "off"]).transform((value) => value === "on").optional(),
  publicTechnologies: z.enum(["on", "off"]).transform((value) => value === "on").optional(),
});

const emailSchema = z.object({
  email: z.email("Adresse email invalide.").trim().toLowerCase(),
});

function getFieldErrors(error: z.ZodError) {
  return error.flatten().fieldErrors;
}

async function getAuthenticatedClient() {
  if (!hasSupabaseEnv()) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  return { supabase, user: data.user };
}

export async function saveUserPreferencesAction(input: unknown): Promise<SettingsActionState> {
  const parsed = userPreferencesSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Certaines préférences contiennent des valeurs invalides." };
  }

  const auth = await getAuthenticatedClient();
  if (!auth) return { ok: false, message: "Votre session a expiré. Reconnectez-vous pour enregistrer vos préférences." };

  const { data: current, error: readError } = await auth.supabase
    .from("user_preferences")
    .select("preferences")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (readError) {
    return { ok: false, message: "Impossible de charger vos préférences avant l’enregistrement." };
  }

  const existing = typeof current?.preferences === "object" &&
    current.preferences !== null &&
    !Array.isArray(current.preferences)
    ? current.preferences
    : {};

  const { error } = await auth.supabase.from("user_preferences").upsert(
    {
      user_id: auth.user.id,
      theme: parsed.data.theme,
      language: parsed.data.language,
      preferences: { ...existing, ...preferencesForStorage(parsed.data) },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  if (error) {
    return { ok: false, message: "Impossible d’enregistrer vos préférences. Elles restent conservées sur cet appareil." };
  }

  revalidatePath("/", "layout");
  return { ok: true, message: "Préférences enregistrées dans votre compte." };
}

export async function saveProfileAction(
  _state: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName"),
    username: formData.get("username"),
    bio: formData.get("bio"),
    publicProfileEnabled: formData.get("publicProfileEnabled") ? "on" : "off",
    publicJoinDate: formData.get("publicJoinDate") ? "on" : "off",
    publicTechnologies: formData.get("publicTechnologies") ? "on" : "off",
  });
  if (!parsed.success) return { ok: false, errors: getFieldErrors(parsed.error) };

  const auth = await getAuthenticatedClient();
  if (!auth) return { ok: false, message: "Votre session a expiré. Reconnectez-vous avant de modifier votre profil." };

  const { data, error } = await auth.supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      username: parsed.data.username,
      bio: parsed.data.bio || null,
      public_profile_enabled: parsed.data.publicProfileEnabled ?? false,
      public_join_date: parsed.data.publicJoinDate ?? false,
      public_technologies: parsed.data.publicTechnologies ?? false,
      updated_at: new Date().toISOString(),
    })
    .eq("id", auth.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    const message = error.code === "23505"
      ? "Ce nom d’utilisateur est déjà utilisé."
      : "Impossible d’enregistrer votre profil. Réessayez.";
    return { ok: false, message };
  }
  if (!data) return { ok: false, message: "Votre profil est introuvable. Reconnectez-vous puis réessayez." };

  revalidatePath("/parametres");
  revalidatePath("/dashboard");
  return { ok: true, message: "Votre profil a été mis à jour." };
}

export async function changePasswordAction(
  _state: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { ok: false, errors: getFieldErrors(parsed.error) };

  const auth = await getAuthenticatedClient();
  if (!auth) return { ok: false, message: "Votre session a expiré. Reconnectez-vous avant de modifier le mot de passe." };

  const { error } = await auth.supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, message: "Supabase n’a pas pu modifier le mot de passe. Vérifiez votre session puis réessayez." };

  return { ok: true, message: "Votre mot de passe a été modifié." };
}

export async function requestEmailChangeAction(
  _state: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const parsed = emailSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { ok: false, errors: getFieldErrors(parsed.error) };

  const auth = await getAuthenticatedClient();
  if (!auth) return { ok: false, message: "Votre session a expiré. Reconnectez-vous avant de modifier l’adresse email." };
  if (parsed.data.email === auth.user.email?.toLowerCase()) {
    return { ok: false, message: "Cette adresse email est déjà associée à votre compte." };
  }

  let origin: string;
  try {
    origin = getSiteOrigin();
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "L’URL du site est mal configurée." };
  }
  const next = `/parametres?emailChanged=1&requestedEmail=${encodeURIComponent(parsed.data.email)}`;
  const { error } = await auth.supabase.auth.updateUser(
    { email: parsed.data.email },
    { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  );
  if (error) return { ok: false, message: "Le serveur n’a pas pu envoyer la demande de changement d’adresse. Réessayez." };

  return {
    ok: true,
    message: "Demande envoyée. L’adresse actuelle reste active jusqu’à la confirmation demandée par Supabase.",
  };
}

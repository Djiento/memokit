"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";

import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  recoverySchema,
  signinSchema,
  signupSchema,
  updatePasswordSchema,
} from "@/features/auth/validations";

export type AuthActionState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string[]>;
};

function fieldErrors(error: unknown) {
  if (typeof error === "object" && error !== null && "flatten" in error) {
    const zodError = error as { flatten: () => { fieldErrors: Record<string, string[]> } };
    return zodError.flatten().fieldErrors;
  }
  return undefined;
}

async function appOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  }
  const requestHeaders = await headers();
  const forwardedProto = requestHeaders.get("x-forwarded-proto");
  const forwardedHost = requestHeaders.get("x-forwarded-host");
  const host = forwardedHost ?? requestHeaders.get("host");
  if (host) return `${forwardedProto ?? "http"}://${host}`;
  return "http://localhost:3000";
}

function configurationError(): AuthActionState | null {
  return hasSupabaseEnv()
    ? null
    : {
        ok: false,
        message:
          "Supabase n’est pas configuré sur ce serveur. Ajoutez NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY dans .env.local, puis redémarrez Next.js.",
      };
}

export async function signupAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
    acceptedTerms: formData.get("acceptedTerms"),
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const configError = configurationError();
  if (configError) return configError;

  const supabase = await createClient();
  const origin = await appOrigin();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.name, full_name: parsed.data.name },
      emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
    },
  });

  if (error) {
    return {
      ok: false,
      message: "Impossible de démarrer l’inscription pour le moment. Réessayez plus tard.",
    };
  }

  if (!data.user) {
    return {
      ok: true,
      message: "Si cette adresse peut être utilisée, un email de confirmation a été envoyé.",
    };
  }

  return redirect(`/attente-confirmation?email=${encodeURIComponent(parsed.data.email)}`);
}

export async function signinAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = signinSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const configError = configurationError();
  if (configError) return configError;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { ok: false, message: "Email ou mot de passe incorrect." };
  }
  if (!data.user.email_confirmed_at) {
    await supabase.auth.signOut();
    return redirect(`/attente-confirmation?email=${encodeURIComponent(parsed.data.email)}&confirmed=0`);
  }

  redirect("/dashboard");
}

export async function recoveryAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = recoverySchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const configError = configurationError();
  if (configError) return configError;

  const supabase = await createClient();
  const origin = await appOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/mise-a-jour-mot-de-passe`,
  });
  if (error) {
    return { ok: false, message: "Impossible d’envoyer le lien pour le moment. Réessayez plus tard." };
  }

  return {
    ok: true,
    message: "Si un compte correspond à cette adresse, un email de récupération a été envoyé.",
  };
}

export async function updatePasswordAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const configError = configurationError();
  if (configError) return configError;

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    return { ok: false, message: "Le lien est invalide ou expiré. Demandez un nouveau lien." };
  }

  await supabase.auth.signOut();
  redirect("/connexion?passwordUpdated=1");
}

export async function signoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}

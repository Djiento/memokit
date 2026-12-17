import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .regex(/[a-zA-Z]/, "Le mot de passe doit contenir une lettre.")
  .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre.");

export const signupSchema = z
  .object({
    name: z.string().trim().min(2, "Le nom doit contenir au moins 2 caractères.").max(100),
    email: z.email("Adresse email invalide.").trim().toLowerCase(),
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptedTerms: z.literal("on", { error: "Vous devez accepter les conditions d’utilisation." }),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    error: "Les mots de passe ne correspondent pas.",
  });

export const signinSchema = z.object({
  email: z.email("Adresse email invalide.").trim().toLowerCase(),
  password: z.string().min(1, "Saisissez votre mot de passe."),
});

export const recoverySchema = z.object({
  email: z.email("Adresse email invalide.").trim().toLowerCase(),
});

export const updatePasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    error: "Les mots de passe ne correspondent pas.",
  });

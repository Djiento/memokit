"use client";

import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import { useActionState } from "react";

import { signupAction, type AuthActionState } from "@/app/actions/auth";

export default function SignUpPage() {
  const [state, action, pending] = useActionState<AuthActionState, FormData>(
    signupAction,
    {},
  );

  return (
    <div className="auth-card">
      <div className="auth-icon"><Mail size={20} /></div>
      <div className="eyebrow">VOTRE SAVOIR, À PORTÉE DE MAIN</div>
      <h1>Créer un compte</h1>
      <p className="auth-intro">Un espace personnel pour toutes vos notes techniques.</p>
      {state.message && <div className="auth-status" role="status">{state.message}</div>}
      <form action={action} className="auth-form">
        <label htmlFor="name">Nom complet</label>
        <input id="name" name="name" type="text" placeholder="Votre nom" autoComplete="name" required />
        {state.errors?.name && <p className="auth-error">{state.errors.name[0]}</p>}
        <label htmlFor="email">Adresse e-mail</label>
        <input id="email" name="email" type="email" placeholder="vous@exemple.com" autoComplete="email" required />
        {state.errors?.email && <p className="auth-error">{state.errors.email[0]}</p>}
        <label htmlFor="password">Mot de passe</label>
        <input id="password" name="password" type="password" placeholder="Au moins 8 caractères" autoComplete="new-password" required />
        {state.errors?.password && <p className="auth-error">{state.errors.password[0]}</p>}
        <label htmlFor="confirmPassword">Confirmation du mot de passe</label>
        <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required />
        {state.errors?.confirmPassword && <p className="auth-error">{state.errors.confirmPassword[0]}</p>}
        <label className="auth-checkbox">
          <input type="checkbox" name="acceptedTerms" required />
          J’accepte les conditions d’utilisation et la politique de confidentialité.
        </label>
        {state.errors?.acceptedTerms && <p className="auth-error">{state.errors.acceptedTerms[0]}</p>}
        <button className="button button-primary auth-submit" type="submit" disabled={pending}>
          {pending ? "Création…" : "Créer mon compte"} <ArrowRight size={16} />
        </button>
      </form>
      <p className="auth-switch">Vous avez déjà un compte ? <Link href="/connexion">Se connecter</Link></p>
    </div>
  );
}

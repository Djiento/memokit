"use client";

import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import { useActionState } from "react";

import { signinAction, type AuthActionState } from "@/app/actions/auth";

export default function SignInPage() {
  const [state, action, pending] = useActionState<AuthActionState, FormData>(
    signinAction,
    {},
  );

  return (
    <div className="auth-card">
      <div className="auth-icon"><Mail size={20} /></div>
      <div className="eyebrow">HEUREUX DE VOUS REVOIR</div>
      <h1>Connexion</h1>
      <p className="auth-intro">Accédez à votre espace de connaissances.</p>
      {state.message && <div className="auth-status auth-error" role="alert">{state.message}</div>}
      <form action={action} className="auth-form">
        <label htmlFor="email">Adresse e-mail</label>
        <input id="email" name="email" type="email" placeholder="vous@exemple.com" autoComplete="email" required />
        {state.errors?.email && <p className="auth-error">{state.errors.email[0]}</p>}
        <label htmlFor="password">Mot de passe</label>
        <input id="password" name="password" type="password" placeholder="••••••••••••" autoComplete="current-password" required />
        {state.errors?.password && <p className="auth-error">{state.errors.password[0]}</p>}
        <div className="form-help"><span>Au moins 8 caractères</span><Link href="/mot-de-passe-oublie">Mot de passe oublié ?</Link></div>
        <button className="button button-primary auth-submit" type="submit" disabled={pending}>
          {pending ? "Connexion…" : "Se connecter"} <ArrowRight size={16} />
        </button>
      </form>
      <p className="auth-switch">Pas encore de compte ? <Link href="/inscription">Créer un compte</Link></p>
    </div>
  );
}
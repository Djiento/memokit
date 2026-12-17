"use client";

import Link from "next/link";
import { Mail } from "lucide-react";
import { useActionState } from "react";

import { recoveryAction, type AuthActionState } from "@/app/actions/auth";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<AuthActionState, FormData>(
    recoveryAction,
    {},
  );

  return (
    <div className="auth-card">
      <div className="auth-icon"><Mail size={20} /></div>
      <div className="eyebrow">RÉINITIALISATION</div>
      <h1>Mot de passe oublié</h1>
      <p className="auth-intro">Nous vous enverrons un lien sécurisé.</p>
      {state.message && <div className="auth-status" role="status">{state.message}</div>}
      <form action={action} className="auth-form">
        <label htmlFor="email">Adresse e-mail</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
        {state.errors?.email && <p className="auth-error">{state.errors.email[0]}</p>}
        <button className="button button-primary auth-submit" type="submit" disabled={pending}>
          {pending ? "Envoi…" : "Envoyer le lien"}
        </button>
      </form>
      <p className="auth-switch"><Link href="/connexion">Retour à la connexion</Link></p>
    </div>
  );
}

"use client";

import { KeyRound } from "lucide-react";
import { useActionState } from "react";

import { updatePasswordAction, type AuthActionState } from "@/app/actions/auth";

export default function UpdatePasswordPage() {
  const [state, action, pending] = useActionState<AuthActionState, FormData>(
    updatePasswordAction,
    {},
  );

  return (
    <div className="auth-card">
      <div className="auth-icon"><KeyRound size={20} /></div>
      <div className="eyebrow">NOUVEAU MOT DE PASSE</div>
      <h1>Définir votre mot de passe</h1>
      <p className="auth-intro">Choisissez un mot de passe robuste.</p>
      {state.message && <div className="auth-status auth-error" role="alert">{state.message}</div>}
      <form action={action} className="auth-form">
        <label htmlFor="password">Nouveau mot de passe</label>
        <input id="password" name="password" type="password" autoComplete="new-password" required />
        {state.errors?.password && <p className="auth-error">{state.errors.password[0]}</p>}
        <label htmlFor="confirmPassword">Confirmation</label>
        <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required />
        {state.errors?.confirmPassword && <p className="auth-error">{state.errors.confirmPassword[0]}</p>}
        <button className="button button-primary auth-submit" type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </button>
      </form>
    </div>
  );
}

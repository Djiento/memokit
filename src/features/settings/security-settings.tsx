"use client";

import { KeyRound, Mail, ShieldCheck } from "lucide-react";
import { useActionState } from "react";

import {
  changePasswordAction,
  requestEmailChangeAction,
  type SettingsActionState,
} from "@/app/actions/settings";

export function SecuritySettings({
  email,
  emailChangeConfirmed,
  emailChangePendingStep,
}: {
  email: string;
  emailChangeConfirmed: boolean;
  emailChangePendingStep: boolean;
}) {
  const [passwordState, passwordAction, passwordPending] =
    useActionState<SettingsActionState, FormData>(changePasswordAction, {});
  const [emailState, emailAction, emailPending] =
    useActionState<SettingsActionState, FormData>(requestEmailChangeAction, {});

  return (
    <section className="settings-section panel" id="securite" aria-labelledby="security-heading">
      <div className="settings-section-heading">
        <span className="settings-icon"><ShieldCheck size={19} /></span>
        <div>
          <h2 id="security-heading">Sécurité du compte</h2>
          <p>Les modifications sensibles sont vérifiées par Supabase Auth côté serveur.</p>
        </div>
      </div>

      <div className="settings-security-grid">
        <div className="settings-subsection">
          <div className="settings-subsection-title"><KeyRound size={17} /><h3>Mot de passe</h3></div>
          <form action={passwordAction} className="settings-form settings-form-single">
            <div className="settings-field">
              <label htmlFor="new-password">Nouveau mot de passe</label>
              <input id="new-password" name="password" type="password" autoComplete="new-password" required minLength={8} />
              {passwordState.errors?.password && <small className="settings-field-error">{passwordState.errors.password[0]}</small>}
            </div>
            <div className="settings-field">
              <label htmlFor="confirm-new-password">Confirmer le mot de passe</label>
              <input
                id="confirm-new-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
              />
              {passwordState.errors?.confirmPassword && <small className="settings-field-error">{passwordState.errors.confirmPassword[0]}</small>}
            </div>
            {passwordState.message && (
              <p className={passwordState.ok ? "settings-status" : "settings-status settings-error"} role={passwordState.ok ? "status" : "alert"}>
                {passwordState.message}
              </p>
            )}
            <button className="button button-primary" type="submit" disabled={passwordPending}>
              {passwordPending ? "Mise à jour…" : "Modifier le mot de passe"}
            </button>
          </form>
        </div>

        <div className="settings-subsection">
          <div className="settings-subsection-title"><Mail size={17} /><h3>Adresse email</h3></div>
          <form action={emailAction} className="settings-form settings-form-single">
            <div className="settings-field">
              <label htmlFor="current-account-email">Adresse actuelle</label>
              <input id="current-account-email" type="email" value={email} readOnly disabled />
            </div>
            <div className="settings-field">
              <label htmlFor="new-account-email">Nouvelle adresse</label>
              <input id="new-account-email" name="email" type="email" autoComplete="email" required />
              {emailState.errors?.email && <small className="settings-field-error">{emailState.errors.email[0]}</small>}
            </div>
            {emailState.message && (
              <p className={emailState.ok ? "settings-status" : "settings-status settings-error"} role={emailState.ok ? "status" : "alert"}>
                {emailState.message}
              </p>
            )}
            {emailChangeConfirmed && (
              <p className="settings-status" role="status">
                Confirmation vérifiée par Supabase. L’adresse actuellement confirmée est {email}.
              </p>
            )}
            {emailChangePendingStep && (
              <p className="settings-status settings-warning" role="status">
                Supabase a validé une étape de confirmation; l’adresse affichée reste celle actuellement confirmée.
              </p>
            )}
            <button className="button button-primary" type="submit" disabled={emailPending}>
              {emailPending ? "Envoi…" : "Demander le changement d’adresse"}
            </button>
          </form>
          <p className="settings-note">La nouvelle adresse ne sera active qu’après les confirmations demandées par Supabase.</p>
        </div>
      </div>

      <div className="settings-session-note">
        <strong>Sessions</strong>
        <p>MemoKit ne dispose pas d’une interface permettant de lister ou révoquer les autres sessions. La déconnexion sécurisée disponible dans la navigation ferme la session de cet appareil.</p>
      </div>
    </section>
  );
}

"use client";

import { Camera, UserRound } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { saveProfileAction, type SettingsActionState } from "@/app/actions/settings";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export type ProfileSettingsData = {
  displayName: string;
  username: string;
  bio: string;
  email: string;
  createdAt: string;
  avatarUrl: string | null;
  avatarError: string | null;
  publicProfileEnabled: boolean;
  publicJoinDate: boolean;
  publicTechnologies: boolean;
};

export function ProfileSettings({ profile }: { profile: ProfileSettingsData }) {
  const [state, action, pending] = useActionState<SettingsActionState, FormData>(saveProfileAction, {});
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [avatarMessage, setAvatarMessage] = useState(profile.avatarError ?? "");
  const [isUploading, startUpload] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const initials = profile.displayName.trim().slice(0, 1).toUpperCase() || "D";

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [router, state.ok]);

  function uploadAvatar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = fileInput.current?.files?.[0];
    if (!file) {
      setAvatarMessage("Sélectionnez une image avant de continuer.");
      return;
    }
    if (!AVATAR_TYPES.has(file.type)) {
      setAvatarMessage("Seules les images JPEG, PNG et WebP sont acceptées.");
      return;
    }
    if (file.size === 0 || file.size > MAX_AVATAR_BYTES) {
      setAvatarMessage("L’image doit peser entre 1 octet et 2 Mo.");
      return;
    }

    startUpload(async () => {
      setAvatarMessage("");
      const formData = new FormData();
      formData.set("avatar", file);

      try {
        const response = await fetch("/api/profile/avatar", { method: "POST", body: formData });
        const result: unknown = await response.json();
        if (!response.ok || typeof result !== "object" || result === null || !("avatarUrl" in result)) {
          const message = typeof result === "object" && result !== null && "message" in result &&
            typeof result.message === "string"
            ? result.message
            : "Impossible de charger l’image.";
          setAvatarMessage(message);
          return;
        }

        if (typeof result.avatarUrl !== "string") {
          setAvatarMessage("Le serveur n’a pas retourné une image utilisable.");
          return;
        }
        setAvatarUrl(result.avatarUrl);
        setAvatarMessage("Photo de profil mise à jour.");
        if (fileInput.current) fileInput.current.value = "";
        router.refresh();
      } catch {
        setAvatarMessage("Erreur réseau pendant le chargement. Réessayez sans quitter cette page.");
      }
    });
  }

  return (
    <section className="settings-section panel" id="profil" aria-labelledby="profile-heading">
      <div className="settings-section-heading">
        <span className="settings-icon"><UserRound size={19} /></span>
        <div>
          <h2 id="profile-heading">Mon profil</h2>
          <p>Les informations personnelles associées à votre compte.</p>
        </div>
      </div>

      <div className="profile-summary">
        <div
          className="settings-avatar"
          role={avatarUrl ? "img" : undefined}
          aria-label={avatarUrl ? `Photo de ${profile.displayName}` : undefined}
          style={avatarUrl ? { backgroundImage: `url(${JSON.stringify(avatarUrl)})` } : undefined}
        >
          {!avatarUrl && initials}
        </div>
        <div className="profile-summary-text">
          <strong>{profile.displayName}</strong>
          <span>{profile.email}</span>
          <small>Compte créé le {profile.createdAt}</small>
        </div>
        <form className="avatar-upload-form" onSubmit={uploadAvatar}>
          <label className="button button-secondary avatar-file-label">
            <Camera size={15} />
            <span>Choisir une photo</span>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Choisir une photo de profil"
            />
          </label>
          <button className="button button-primary" type="submit" disabled={isUploading}>
            {isUploading ? "Chargement…" : "Mettre à jour"}
          </button>
        </form>
      </div>
      {avatarMessage && (
        <p className={profile.avatarError && !avatarUrl ? "settings-status settings-warning" : "settings-status"} role="status">
          {avatarMessage}
        </p>
      )}

      <form action={action} className="settings-form">
        <div className="settings-field">
          <label htmlFor="profile-email">Adresse email</label>
          <input id="profile-email" type="email" value={profile.email} disabled readOnly />
          <small>Modifiez votre adresse dans la section Sécurité.</small>
        </div>
        <div className="settings-field">
          <label htmlFor="profile-display-name">Nom d’affichage</label>
          <input
            id="profile-display-name"
            name="displayName"
            type="text"
            defaultValue={profile.displayName}
            autoComplete="name"
            required
            minLength={2}
            maxLength={100}
          />
          {state.errors?.displayName && <small className="settings-field-error">{state.errors.displayName[0]}</small>}
        </div>
        <div className="settings-field">
          <label htmlFor="profile-username">Nom d’utilisateur</label>
          <input
            id="profile-username"
            name="username"
            type="text"
            defaultValue={profile.username}
            autoComplete="username"
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9_]{3,30}"
            aria-describedby="profile-username-help"
          />
          <small id="profile-username-help">Optionnel; 3 à 30 lettres, chiffres ou tirets bas.</small>
          {state.errors?.username && <small className="settings-field-error">{state.errors.username[0]}</small>}
        </div>
        <div className="settings-field settings-field-wide">
          <label htmlFor="profile-bio">Biographie</label>
          <textarea id="profile-bio" name="bio" defaultValue={profile.bio} rows={3} maxLength={500} />
          {state.errors?.bio && <small className="settings-field-error">{state.errors.bio[0]}</small>}
        </div>
        <fieldset className="settings-field settings-field-wide">
          <legend>Visibilité du profil communautaire</legend>
          <label>
            <input type="checkbox" name="publicProfileEnabled" defaultChecked={profile.publicProfileEnabled} />
            Activer mon profil public
          </label>
          <label>
            <input type="checkbox" name="publicJoinDate" defaultChecked={profile.publicJoinDate} />
            Afficher ma date d’inscription
          </label>
          <label>
            <input type="checkbox" name="publicTechnologies" defaultChecked={profile.publicTechnologies} />
            Afficher mes technologies publiques
          </label>
        </fieldset>
        {state.message && (
          <p className={state.ok ? "settings-status" : "settings-status settings-error"} role={state.ok ? "status" : "alert"}>
            {state.message}
          </p>
        )}
        <div className="settings-form-actions">
          <button className="button button-primary" type="submit" disabled={pending}>
            {pending ? "Enregistrement…" : "Enregistrer le profil"}
          </button>
        </div>
      </form>
    </section>
  );
}

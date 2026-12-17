"use client";

import { Monitor, Palette } from "lucide-react";
import { useTransition } from "react";

import { useUserPreferences } from "@/features/settings/preferences-provider";
import type { UserPreferences } from "@/features/settings/preferences";

export function PreferencesSettings() {
  const {
    preferences,
    savedPreferences,
    pendingSync,
    syncMessage,
    isSaving,
    setPreferences,
    persistPreferences,
  } = useUserPreferences();
  const [, startTransition] = useTransition();
  const hasChanges = pendingSync || JSON.stringify(preferences) !== JSON.stringify(savedPreferences);

  function update<K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) {
    setPreferences({ ...preferences, [key]: value });
  }

  return (
    <>
      <section className="settings-section panel" id="apparence" aria-labelledby="appearance-heading">
        <div className="settings-section-heading">
          <span className="settings-icon"><Palette size={19} /></span>
          <div>
            <h2 id="appearance-heading">Apparence et affichage</h2>
            <p>Personnalisez l’interface; vos changements sont visibles immédiatement.</p>
          </div>
        </div>
        <div className="settings-control-grid">
          <div className="settings-field">
            <label htmlFor="app-theme">Thème</label>
            <select
              id="app-theme"
              value={preferences.theme}
              onChange={(event) => update("theme", event.target.value as UserPreferences["theme"])}
              disabled={isSaving}
            >
              <option value="SYSTEM">Automatique (système)</option>
              <option value="LIGHT">Clair</option>
              <option value="DARK">Sombre</option>
            </select>
          </div>
          <div className="settings-field">
            <label htmlFor="app-density">Densité</label>
            <select
              id="app-density"
              value={preferences.density}
              onChange={(event) => update("density", event.target.value as UserPreferences["density"])}
              disabled={isSaving}
            >
              <option value="comfortable">Confortable</option>
              <option value="compact">Compacte</option>
            </select>
          </div>
          <div className="settings-field">
            <label htmlFor="app-text-size">Taille du texte de l’interface</label>
            <select
              id="app-text-size"
              value={preferences.interfaceTextSize}
              onChange={(event) =>
                update("interfaceTextSize", event.target.value as UserPreferences["interfaceTextSize"])
              }
              disabled={isSaving}
            >
              <option value="small">Petite</option>
              <option value="normal">Normale</option>
              <option value="large">Grande</option>
            </select>
          </div>
          <div className="settings-field">
            <label htmlFor="app-language">Langue</label>
            <select id="app-language" value="fr" disabled>
              <option value="fr">Français (seule langue disponible)</option>
            </select>
            <small>Aucune autre traduction complète n’est actuellement disponible.</small>
          </div>
        </div>
      </section>

      <section className="settings-section panel" id="editeur" aria-labelledby="editor-heading">
        <div className="settings-section-heading">
          <span className="settings-icon"><Monitor size={19} /></span>
          <div>
            <h2 id="editor-heading">Éditeur</h2>
            <p>Réglages appliqués aux éditeurs CodeMirror et à l’aperçu Markdown disponible.</p>
          </div>
        </div>
        <div className="settings-control-grid">
          <div className="settings-field">
            <label htmlFor="editor-font-size">Taille de police</label>
            <select
              id="editor-font-size"
              value={preferences.editorFontSize}
              onChange={(event) => update("editorFontSize", Number(event.target.value) as UserPreferences["editorFontSize"])}
              disabled={isSaving}
            >
              {[12, 13, 14, 15, 16, 18, 20].map((size) => (
                <option key={size} value={size}>{size} px</option>
              ))}
            </select>
          </div>
          <div className="settings-field">
            <label htmlFor="editor-theme">Thème de l’éditeur</label>
            <select
              id="editor-theme"
              value={preferences.editorTheme}
              onChange={(event) => update("editorTheme", event.target.value as UserPreferences["editorTheme"])}
              disabled={isSaving}
            >
              <option value="system">Adapté au thème MemoKit</option>
              <option value="light">Clair</option>
              <option value="dark">Sombre</option>
            </select>
          </div>
          <div className="settings-field">
            <label htmlFor="editor-indent">Indentation</label>
            <select
              id="editor-indent"
              value={preferences.editorIndentSize}
              onChange={(event) => update("editorIndentSize", Number(event.target.value) as UserPreferences["editorIndentSize"])}
              disabled={isSaving}
            >
              <option value={2}>2 espaces</option>
              <option value={4}>4 espaces</option>
            </select>
          </div>
        </div>
        <div className="settings-checkboxes">
          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={preferences.editorLineNumbers}
              onChange={(event) => update("editorLineNumbers", event.target.checked)}
              disabled={isSaving}
            />
            <span>Afficher les numéros de ligne</span>
          </label>
          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={preferences.editorWordWrap}
              onChange={(event) => update("editorWordWrap", event.target.checked)}
              disabled={isSaving}
            />
            <span>Retour automatique à la ligne</span>
          </label>
          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={preferences.editorPreview}
              onChange={(event) => update("editorPreview", event.target.checked)}
              disabled={isSaving}
            />
            <span>Afficher l’aperçu dans les éditeurs</span>
          </label>
        </div>
      </section>

      <div className="settings-save-bar" aria-live="polite">
        <p className={pendingSync ? "settings-status settings-warning" : "settings-status"}>
          {isSaving ? "Synchronisation avec votre compte…" : syncMessage || "Toutes les préférences sont enregistrées."}
        </p>
        <button
          className="button button-primary"
          type="button"
          onClick={() => startTransition(async () => { await persistPreferences(preferences); })}
          disabled={isSaving || !hasChanges}
        >
          {isSaving ? "Enregistrement…" : "Enregistrer les préférences"}
        </button>
      </div>
    </>
  );
}

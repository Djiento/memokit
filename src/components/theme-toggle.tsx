"use client";

import { Moon, Sun } from "lucide-react";

import { useUserPreferences } from "@/features/settings/preferences-provider";

export function ThemeToggle() {
  const {
    preferences,
    persistPreferences,
    setPreferences,
    isSaving,
    syncMessage,
  } = useUserPreferences();

  function toggle() {
    const currentlyDark = document.documentElement.classList.contains("dark");
    const next = {
      ...preferences,
      theme: currentlyDark ? "LIGHT" as const : "DARK" as const,
    };
    setPreferences(next);
    void persistPreferences(next);
  }

  return (
    <button
      className="icon-button"
      type="button"
      onClick={toggle}
      disabled={isSaving}
      aria-label="Basculer entre le thème clair et sombre"
      title={isSaving ? "Enregistrement du thème…" : syncMessage || "Basculer entre le thème clair et sombre"}
    >
      <Moon className="theme-icon-light" size={18} />
      <Sun className="theme-icon-dark" size={18} />
      <span className="sr-only" aria-live="polite">{syncMessage}</span>
    </button>
  );
}

import type { Metadata } from "next";
import type { ReactNode } from "react";
import Script from "next/script";

import { UserPreferencesProvider } from "@/features/settings/preferences-provider";
import { OfflineSessionManager } from "@/features/offline/offline-session-manager";
import {
  decodeUserPreferences,
  defaultUserPreferences,
  type UserPreferences,
} from "@/features/settings/preferences";
import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

import "./globals.css";
import "./phase08.css";
import "./phase11.css";
import "./phase13.css";
import "./phase14.css";
import "./community.css";
import "./settings.css";

export const metadata: Metadata = {
  title: { default: "MemoKit — Votre mémoire technique", template: "%s · MemoKit" },
  description: "Rassemblez et retrouvez vos connaissances de développeur dans un espace personnel.",
  icons: {
    icon: "/icon.png",
    shortcut: "/icon.png",
    apple: "/icon.png",
  },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  let initialPreferences: UserPreferences = defaultUserPreferences;
  let initialTheme: UserPreferences["theme"] | null = null;
  let userId: string | null = null;
  let sessionKnown = !hasSupabaseEnv();
  let preferencesLoadError: string | null = null;
  if (hasSupabaseEnv()) {
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) {
      preferencesLoadError = "Impossible de vérifier votre session pour charger les préférences.";
    } else if (userData.user) {
      sessionKnown = true;
      userId = userData.user.id;
      const { data, error } = await supabase
        .from("user_preferences")
        .select("theme, language, preferences")
        .eq("user_id", userData.user.id)
        .maybeSingle();
      if (error || !data) {
        preferencesLoadError = "Impossible de charger les préférences du compte; les réglages locaux restent disponibles.";
      } else {
        initialTheme = data.theme;
        const decoded = decodeUserPreferences(data.theme, data.language, data.preferences);
        initialPreferences = decoded.preferences;
        if (!decoded.valid) {
          preferencesLoadError = "Des préférences enregistrées sont invalides; les valeurs par défaut sont utilisées.";
        }
      }
    } else {
      sessionKnown = true;
    }
  }

  const initialThemeValue = JSON.stringify(initialTheme);
  const userIdValue = JSON.stringify(userId);
  const localBackupKeyValue = JSON.stringify(`memokit-preferences:${userId ?? "anonymous"}`);

  return (
    <html
      lang="fr"
      data-scroll-behavior="smooth"
      data-theme-preference={initialTheme ?? initialPreferences.theme}
      suppressHydrationWarning
    >
      <body>
        <Script
          id="memokit-theme-bootstrap"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `try{let t=${initialThemeValue}||(${userIdValue}? "system":localStorage.getItem("memokit-theme")||"system");const b=JSON.parse(localStorage.getItem(${localBackupKeyValue})||"null");if(b&&b.preferences&&["SYSTEM","LIGHT","DARK"].includes(b.preferences.theme)&&(!${initialThemeValue}||b.pendingSync))t=b.preferences.theme;const d=t==="DARK"||t==="dark"||((t==="SYSTEM"||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch{}`,
          }}
        />
        <Script
          src="/pwa/offline-store.js"
          strategy="beforeInteractive"
        />
        <UserPreferencesProvider
          key={userId ?? "anonymous"}
          userId={userId}
          initialPreferences={initialPreferences}
          initialLoadError={preferencesLoadError}
        >
          <OfflineSessionManager ownerId={userId} sessionKnown={sessionKnown} />
          {children}
        </UserPreferencesProvider>
      </body>
    </html>
  );
}

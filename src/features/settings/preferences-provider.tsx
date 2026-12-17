"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { saveUserPreferencesAction } from "@/app/actions/settings";
import {
  defaultUserPreferences,
  type UserPreferences,
  userPreferencesSchema,
} from "@/features/settings/preferences";

type PreferencesContextValue = {
  preferences: UserPreferences;
  savedPreferences: UserPreferences;
  pendingSync: boolean;
  syncMessage: string;
  isSaving: boolean;
  setPreferences: (preferences: UserPreferences) => void;
  persistPreferences: (preferences: UserPreferences) => Promise<boolean>;
};

type LocalBackup = {
  preferences: UserPreferences;
  pendingSync: boolean;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);
const LOCAL_BACKUP_KEY = "memokit-preferences";
const STORAGE_UNAVAILABLE = "__memokit_storage_unavailable__";

function subscribeToLocalBackup(key: string, onChange: () => void) {
  const listener = (event: StorageEvent) => {
    if (event.key === key || event.key === null) onChange();
  };
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

function getLocalBackupSnapshot(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return STORAGE_UNAVAILABLE;
  }
}

function writeLocalBackup(key: string, preferences: UserPreferences, pendingSync: boolean) {
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ preferences, pendingSync } satisfies LocalBackup),
    );
    return true;
  } catch {
    return false;
  }
}

function decodeLocalBackup(raw: string | null): {
  backup: LocalBackup | null;
  invalid: boolean;
  unavailable: boolean;
} {
  if (raw === STORAGE_UNAVAILABLE) return { backup: null, invalid: false, unavailable: true };
  if (!raw) return { backup: null, invalid: false, unavailable: false };

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || !("preferences" in parsed)) {
      return { backup: null, invalid: true, unavailable: false };
    }

    const preferences = userPreferencesSchema.safeParse(parsed.preferences);
    if (!preferences.success) return { backup: null, invalid: true, unavailable: false };

    return {
      backup: {
        preferences: preferences.data,
        pendingSync: "pendingSync" in parsed && parsed.pendingSync === true,
      },
      invalid: false,
      unavailable: false,
    };
  } catch {
    return { backup: null, invalid: true, unavailable: false };
  }
}

export function UserPreferencesProvider({
  children,
  userId,
  initialPreferences = defaultUserPreferences,
  initialLoadError = null,
}: {
  children: ReactNode;
  userId: string | null;
  initialPreferences?: UserPreferences;
  initialLoadError?: string | null;
}) {
  const backupKey = `${LOCAL_BACKUP_KEY}:${userId ?? "anonymous"}`;
  const subscribe = useCallback(
    (onChange: () => void) => subscribeToLocalBackup(backupKey, onChange),
    [backupKey],
  );
  const getSnapshot = useCallback(() => getLocalBackupSnapshot(backupKey), [backupKey]);
  const localBackupRaw = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => null,
  );
  const localBackupState = useMemo(() => decodeLocalBackup(localBackupRaw), [localBackupRaw]);
  const [preferencesOverride, setPreferencesOverride] = useState<UserPreferences | null>(null);
  const [savedPreferences, setSavedPreferences] = useState(initialPreferences);
  const [manualPendingSync, setManualPendingSync] = useState(false);
  const [messageOverride, setMessageOverride] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [hasResolvedSync, setHasResolvedSync] = useState(false);
  const savingRef = useRef(false);
  const useLocalBackup = Boolean(
    localBackupState.backup &&
      !hasResolvedSync &&
      (initialLoadError || localBackupState.backup.pendingSync),
  );
  const preferences = preferencesOverride ??
    (useLocalBackup ? localBackupState.backup!.preferences : initialPreferences);
  const pendingSync = manualPendingSync || useLocalBackup;
  const syncMessage = messageOverride ||
    (useLocalBackup
      ? initialLoadError
        ? "Préférences chargées depuis cet appareil; la synchronisation avec votre compte est indisponible."
        : "Des préférences locales attendent leur enregistrement dans votre compte."
      : localBackupState.invalid
        ? "La copie locale des préférences est invalide et ne peut pas être restaurée."
        : localBackupState.unavailable
          ? "Le navigateur ne permet pas de lire le stockage local des préférences."
          : initialLoadError ?? "");

  useEffect(() => {
    const applyTheme = () => {
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const isDark = preferences.theme === "DARK" ||
        (preferences.theme === "SYSTEM" && systemDark);

      document.documentElement.classList.toggle("dark", isDark);
      document.documentElement.dataset.themePreference = preferences.theme;
      document.documentElement.dataset.density = preferences.density;
      document.documentElement.dataset.interfaceTextSize = preferences.interfaceTextSize;
    };

    applyTheme();
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    mediaQuery.addEventListener("change", applyTheme);
    return () => mediaQuery.removeEventListener("change", applyTheme);
  }, [preferences]);

  const setPreferences = useCallback((next: UserPreferences) => {
    if (savingRef.current) return;
    setPreferencesOverride(next);
    setManualPendingSync(true);
    setMessageOverride("Modifications non enregistrées dans votre compte.");
    if (!writeLocalBackup(backupKey, next, true)) {
      setMessageOverride("Modifications appliquées, mais le stockage local du navigateur est indisponible.");
    }
  }, [backupKey]);

  const persistPreferences = useCallback(async (next: UserPreferences) => {
    if (savingRef.current) return false;

    savingRef.current = true;
    setIsSaving(true);
    setPreferencesOverride(next);
    setManualPendingSync(true);
    const localBackupAvailable = writeLocalBackup(backupKey, next, true);

    try {
      const result = await saveUserPreferencesAction(next);
      if (!result.ok) {
        setMessageOverride(result.message ?? "Impossible d’enregistrer vos préférences.");
        return false;
      }

      setSavedPreferences(next);
      setManualPendingSync(false);
      setHasResolvedSync(true);
      const savedLocally = writeLocalBackup(backupKey, next, false);
      setMessageOverride(
        savedLocally
          ? result.message ?? "Préférences enregistrées dans votre compte."
          : "Préférences enregistrées dans votre compte, mais indisponibles hors ligne sur cet appareil.",
      );
      return true;
    } catch {
      setMessageOverride(
        localBackupAvailable
          ? "Erreur réseau. Vos préférences restent sauvegardées sur cet appareil et peuvent être réessayées."
          : "Erreur réseau; les préférences restent appliquées jusqu’à la fermeture de cette page.",
      );
      return false;
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }, [backupKey]);

  const value = useMemo(
    () => ({
      preferences,
      savedPreferences,
      pendingSync,
      syncMessage,
      isSaving,
      setPreferences,
      persistPreferences,
    }),
    [
      isSaving,
      pendingSync,
      persistPreferences,
      preferences,
      savedPreferences,
      setPreferences,
      syncMessage,
    ],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function useUserPreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("UserPreferencesProvider is missing.");
  return context;
}

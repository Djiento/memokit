"use client";

import { useEffect } from "react";

import { useUserPreferences } from "@/features/settings/preferences-provider";

function reportStorageError(error: unknown) {
  const message = error instanceof Error ? error.message : "Le stockage local est indisponible.";
  window.dispatchEvent(new CustomEvent("memokit-offline-error", { detail: { message } }));
}

export function OfflineSessionManager({
  ownerId,
  sessionKnown,
}: {
  ownerId: string | null;
  sessionKnown: boolean;
}) {
  const { preferences } = useUserPreferences();

  useEffect(() => {
    if (!sessionKnown) return;
    const store = window.MemoKitOfflineStore;
    if (!store) {
      reportStorageError(new Error("Le module de stockage local n’a pas pu être chargé."));
      return;
    }
    void store.reconcileAccount(ownerId).catch(reportStorageError);
  }, [ownerId, sessionKnown]);

  useEffect(() => {
    if (!ownerId) return;
    const store = window.MemoKitOfflineStore;
    if (!store) return;
    void store.savePreferences(ownerId, preferences).catch(reportStorageError);
  }, [ownerId, preferences]);

  return null;
}

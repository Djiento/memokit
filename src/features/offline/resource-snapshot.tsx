"use client";

import { useEffect } from "react";

function reportStorageError(error: unknown) {
  const message = error instanceof Error ? error.message : "Les ressources n’ont pas pu être conservées hors ligne.";
  window.dispatchEvent(new CustomEvent("memokit-offline-error", { detail: { message } }));
}

export function ResourceRowsSnapshot({ ownerId, resources }: { ownerId: string; resources: unknown[] }) {
  useEffect(() => {
    const store = window.MemoKitOfflineStore;
    if (!store) {
      reportStorageError(new Error("Le stockage local n’est pas disponible."));
      return;
    }
    void store.cacheResources(ownerId, resources).catch(reportStorageError);
  }, [ownerId, resources]);
  return null;
}

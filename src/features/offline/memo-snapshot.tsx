"use client";

import { useEffect } from "react";

import type { MemoOptions } from "@/features/memos/types";

function reportStorageError(error: unknown) {
  const message = error instanceof Error ? error.message : "Les données n’ont pas pu être conservées hors ligne.";
  window.dispatchEvent(new CustomEvent("memokit-offline-error", { detail: { message } }));
}

export function MemoOptionsSnapshot({ ownerId, options }: { ownerId: string; options: MemoOptions }) {
  useEffect(() => {
    const store = window.MemoKitOfflineStore;
    if (!store) {
      reportStorageError(new Error("Le stockage local n’est pas disponible."));
      return;
    }
    void store.cacheOptions(ownerId, options).catch(reportStorageError);
  }, [options, ownerId]);
  return null;
}

export function MemoRowsSnapshot({ ownerId, memos }: { ownerId: string; memos: unknown[] }) {
  useEffect(() => {
    const store = window.MemoKitOfflineStore;
    if (!store) {
      reportStorageError(new Error("Le stockage local n’est pas disponible."));
      return;
    }
    void store.cacheMemos(ownerId, memos).catch(reportStorageError);
  }, [memos, ownerId]);
  return null;
}

"use client";

import { useEffect } from "react";

import type { OfflineQueueOperation } from "@/features/offline/store";

type SyncStatus = "syncing" | "synced" | "pending" | "offline" | "error" | "revoked";

type SyncResult = {
  id: string;
  status: "ACCEPTED" | "FAILED" | "CONFLICT";
  [key: string]: unknown;
};

type SyncPage = {
  changes: Array<{ memo: { id: string; [key: string]: unknown }; cursor: number }>;
  nextCursor: number;
  hasMore: boolean;
};

const activeSyncs = new Map<string, Promise<void>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function responseBody(response: Response) {
  try {
    const body: unknown = await response.json();
    return isRecord(body) ? body : {};
  } catch {
    return {};
  }
}

async function postSync(body: Record<string, unknown>) {
  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
  });
  const result = await responseBody(response);
  if (!response.ok) {
    const error = new Error(typeof result.message === "string" ? result.message : "La synchronisation a échoué.");
    Object.assign(error, { status: response.status, revoked: result.revoked === true });
    throw error;
  }
  return result;
}

function dispatchSyncStatus(state: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent("memokit-sync-status", { detail: state }));
}

async function runSync(ownerId: string) {
  const store = window.MemoKitOfflineStore;
  if (!store) throw new Error("Le stockage local est indisponible.");
  let currentState: Record<string, unknown> | null = null;
  let latestSyncAt: string | null = null;
  let operationCount = 0;
  let rounds = 0;
  try {
    await store.reconcileAccount(ownerId);
    if (!navigator.onLine) {
      const state = { status: "offline" satisfies SyncStatus };
      await store.setSyncState(ownerId, state);
      dispatchSyncStatus(state);
      return;
    }

    currentState = await store.getSyncState(ownerId);
    if (currentState?.status === "revoked") {
      dispatchSyncStatus(currentState);
      return;
    }
    await store.recoverInterrupted(ownerId);
    const initialState = { ...(currentState ?? {}), status: "syncing" satisfies SyncStatus, error: null };
    await store.setSyncState(ownerId, initialState);
    dispatchSyncStatus(initialState);

    const deviceId = store.getDeviceId();
    const deviceName = store.getDeviceName();
    while (rounds < 20) {
      rounds += 1;
      await store.normalizeQueue(ownerId);
      const operations = await store.claimQueue(ownerId, 25);
      operationCount += operations.length;
      let response: Record<string, unknown>;
      try {
        response = await postSync({
          action: "sync",
          accountId: ownerId,
          deviceId,
          deviceName,
          operations: operations.map((item: OfflineQueueOperation) => ({
            id: item.id,
            deviceId: item.deviceId,
            memoId: item.memoId,
            operation: item.operation,
            baseRevision: item.baseRevision,
            payload: item.payload,
          })),
        });
      } catch (error) {
        if (operations.length) {
          await store.releaseQueue(
            ownerId,
            operations.map((item) => item.id),
            error instanceof Error ? error.message : "Connexion interrompue.",
          );
        }
        if (isRecord(error) && error.revoked === true) {
          const state = { status: "revoked" satisfies SyncStatus, error: error instanceof Error ? error.message : "Appareil révoqué." };
          await store.setSyncState(ownerId, state);
          dispatchSyncStatus(state);
          return;
        }
        throw error;
      }

      const resultEnvelope = isRecord(response.results) ? response.results : {};
      const results = Array.isArray(resultEnvelope.results) ? resultEnvelope.results as SyncResult[] : [];
      for (const result of results) await store.applySyncResult(ownerId, result);

      const page = response.page;
      if (!isRecord(page) || !Array.isArray(page.changes) || !Number.isInteger(page.nextCursor)) {
        throw new Error("La réponse de réception n’est pas valide.");
      }
      const syncPage = page as unknown as SyncPage;
      await store.applyRemoteChanges(ownerId, syncPage.changes);
      await postSync({ action: "ack", accountId: ownerId, deviceId, cursor: syncPage.nextCursor });
      latestSyncAt = new Date().toISOString();

      if (syncPage.hasMore) continue;
      if (operations.length > 0) continue;
      break;
    }

    const queue = await store.getQueue(ownerId);
    const openOperations = queue.filter((item) =>
      ["PENDING", "PROCESSING", "FAILED", "CONFLICT"].includes(item.status),
    );
    const conflictCount = queue.filter((item) => item.status === "CONFLICT").length;
    const failedCount = queue.filter((item) => item.status === "FAILED").length;
    const previousState = await store.getSyncState(ownerId);
    const state = {
      status: conflictCount ? "pending" : failedCount ? "error" : openOperations.length ? "pending" : "synced",
      lastSyncedAt: latestSyncAt ?? previousState?.lastSyncedAt ?? null,
      pendingCount: openOperations.length,
      conflictCount,
      failedCount,
      error: failedCount ? "Certaines opérations nécessitent votre attention." : null,
      rounds,
      operationsProcessed: operationCount,
    } satisfies Record<string, unknown>;
    await store.setSyncState(ownerId, state);
    dispatchSyncStatus(state);
  } catch (error) {
    let accountStillActive = false;
    try {
      accountStillActive = store.activeAccountId() === ownerId;
    } catch {
      accountStillActive = false;
    }
    if (!accountStillActive) return;
    const state = {
      status: "error" satisfies SyncStatus,
      error: error instanceof Error ? error.message : "La synchronisation a échoué.",
      lastSyncedAt: latestSyncAt ?? currentState?.lastSyncedAt ?? null,
    };
    dispatchSyncStatus(state);
    try {
      await store.setSyncState(ownerId, state);
    } catch (storageError) {
      dispatchSyncStatus({
        ...state,
        error: storageError instanceof Error ? storageError.message : "L’état local de synchronisation n’a pas pu être enregistré.",
      });
    }
  }
}

export function requestAccountSync(ownerId: string) {
  const current = activeSyncs.get(ownerId);
  if (current) return current;
  const task = runSync(ownerId).finally(() => {
    if (activeSyncs.get(ownerId) === task) activeSyncs.delete(ownerId);
  });
  activeSyncs.set(ownerId, task);
  return task;
}

export function SyncCoordinator({ ownerId }: { ownerId: string }) {
  useEffect(() => {
    let active = true;
    let debounceTimer = 0;
    const request = () => {
      if (!active) return;
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (active) void requestAccountSync(ownerId);
      }, 250);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") request();
    };

    request();
    window.addEventListener("online", request);
    window.addEventListener("focus", request);
    window.addEventListener("memokit-sync-request", request);
    document.addEventListener("visibilitychange", onVisibilityChange);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") request();
    }, 45000);

    return () => {
      active = false;
      window.clearTimeout(debounceTimer);
      window.clearInterval(interval);
      window.removeEventListener("online", request);
      window.removeEventListener("focus", request);
      window.removeEventListener("memokit-sync-request", request);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [ownerId]);

  return null;
}

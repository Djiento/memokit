"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import type { OfflineMemoRow, OfflineQueueOperation, OfflineSyncConflict } from "@/features/offline/store";

type Device = {
  deviceId: string;
  name: string;
  createdAt: string;
  lastSeenAt: string;
  lastSyncedAt: string | null;
  revokedAt: string | null;
};

type Conflict = {
  id: string;
  memoId: string;
  operation: "CREATE" | "UPDATE" | "DELETE";
  baseRevision: number;
  local: Record<string, unknown>;
  remote: OfflineMemoRow;
  createdAt: string;
  resolutionOperationId?: string;
  localMemo?: OfflineMemoRow | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function displayDate(value: string | null) {
  if (!value) return "Jamais";
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime()) ? "Date inconnue" : timestamp.toLocaleString("fr-FR");
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.map((item) => isRecord(item) ? item.name : String(item)).join(", ") || "Aucun";
  return String(value);
}

async function postAction(input: Record<string, unknown>) {
  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(input),
  });
  let body: unknown = {};
  try {
    body = await response.json();
  } catch {
    body = {};
  }
  if (!response.ok) {
    const message = isRecord(body) && typeof body.message === "string"
      ? body.message
      : "La demande de synchronisation a échoué.";
    throw new Error(message);
  }
  return isRecord(body) ? body : {};
}

export function SyncSettings({ ownerId }: { ownerId: string }) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [failedOperations, setFailedOperations] = useState<OfflineQueueOperation[]>([]);
  const [currentDeviceId, setCurrentDeviceId] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [syncState, setSyncState] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const store = window.MemoKitOfflineStore;
    if (!store) {
      setError("Le stockage local est indisponible sur cet appareil.");
      setLoading(false);
      return;
    }

    try {
      const deviceId = store.getDeviceId();
      setCurrentDeviceId(deviceId);
      const [localConflicts, localSyncState, localQueue, response] = await Promise.all([
        store.getConflicts(ownerId),
        store.getSyncState(ownerId),
        store.getQueue(ownerId),
        fetch("/api/sync", { cache: "no-store" }),
      ]);
      const body: unknown = await response.json();
      if (!response.ok || !isRecord(body)) {
        throw new Error(isRecord(body) && typeof body.message === "string"
          ? body.message
          : "La liste des appareils n’est pas disponible.");
      }

      const deviceRows = Array.isArray(body.devices) ? body.devices as Device[] : [];
      const conflictRows = Array.isArray(body.conflicts) ? body.conflicts as Conflict[] : [];
      const localById = new Map<string, OfflineSyncConflict>(localConflicts.map((item) => [item.id, item]));
      const hydratedConflicts = await Promise.all(conflictRows.map(async (conflict) => {
        const localMemo = await store.getMemo(ownerId, conflict.memoId);
        const localConflict = localById.get(conflict.id);
        return {
          ...conflict,
          resolutionOperationId: localConflict?.resolutionOperationId,
          localMemo,
        };
      }));

      setDevices(deviceRows);
      setNames(Object.fromEntries(deviceRows.map((device) => [device.deviceId, device.name])));
      setConflicts(hydratedConflicts);
      setFailedOperations(localQueue.filter((operation) => operation.status === "FAILED"));
      setSyncState(localSyncState);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger l’état de synchronisation.");
    } finally {
      setLoading(false);
    }
  }, [ownerId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    window.addEventListener("memokit-sync-status", refresh);
    window.addEventListener("memokit-offline-changed", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("memokit-sync-status", refresh);
      window.removeEventListener("memokit-offline-changed", refresh);
    };
  }, [refresh]);

  async function renameDevice(event: FormEvent<HTMLFormElement>, device: Device) {
    event.preventDefault();
    const store = window.MemoKitOfflineStore;
    if (!store) return;
    setSavingId(device.deviceId);
    setError("");
    setNotice("");
    try {
      const name = names[device.deviceId]?.trim() || "";
      await postAction({ action: "rename-device", accountId: ownerId, deviceId: device.deviceId, name });
      if (device.deviceId === currentDeviceId) store.saveDeviceName(name);
      setNotice("Le nom de l’appareil a été mis à jour.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Le nom de l’appareil n’a pas été enregistré.");
    } finally {
      setSavingId("");
    }
  }

  async function revokeDevice(device: Device) {
    if (!window.confirm(`Révoquer « ${device.name} » ? Cet appareil ne pourra plus synchroniser tant qu’il reste révoqué.`)) return;
    setSavingId(device.deviceId);
    setError("");
    setNotice("");
    try {
      await postAction({ action: "revoke-device", accountId: ownerId, deviceId: device.deviceId });
      if (device.deviceId === currentDeviceId) {
        const store = window.MemoKitOfflineStore;
        if (store) await store.setSyncState(ownerId, { status: "revoked", error: "Cet appareil a été révoqué." });
      }
      setNotice("L’appareil a été révoqué. Cette action ne supprime pas le compte ni ses données.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "L’appareil n’a pas pu être révoqué.");
    } finally {
      setSavingId("");
    }
  }

  async function resolveConflict(conflict: Conflict, choice: "LOCAL" | "REMOTE") {
    const store = window.MemoKitOfflineStore;
    if (!store) return;
    setSavingId(conflict.id);
    setError("");
    setNotice("");
    try {
      const operationId = conflict.resolutionOperationId || crypto.randomUUID();
      await store.setConflictResolutionId(ownerId, conflict.id, operationId);
      const localPayload = choice === "LOCAL"
        ? await store.memoPayloadFor(ownerId, conflict.memoId) ??
          (conflict.operation === "DELETE" ? undefined : conflict.local)
        : undefined;
      if (choice === "LOCAL" && !localPayload && conflict.operation !== "DELETE") {
        throw new Error("La version locale n’est plus disponible sur cet appareil.");
      }
      const resultBody = await postAction({
        action: "resolve-conflict",
        accountId: ownerId,
        deviceId: currentDeviceId || store.getDeviceId(),
        conflictId: conflict.id,
        operationId,
        choice,
        ...(localPayload ? { localPayload } : {}),
      });
      const result = resultBody.result;
      if (!isRecord(result)) throw new Error("La réponse de résolution du conflit est invalide.");
      if (result.status === "CONFLICT" && isRecord(result.remote)) {
        await store.updateConflictRemote(ownerId, conflict.id, result.remote as OfflineMemoRow);
        await store.setConflictResolutionId(ownerId, conflict.id, crypto.randomUUID());
        setNotice("Le mémo a encore changé sur un autre appareil. Comparez les versions actualisées.");
        await refresh();
        return;
      }
      if (result.status !== "RESOLVED") {
        throw new Error(typeof result.error === "string" ? result.error : "Le conflit n’a pas pu être résolu.");
      }
      const remoteMemo = isRecord(result.memo) ? result.memo as OfflineMemoRow : null;
      await store.completeConflict(ownerId, conflict.id, remoteMemo);
      setNotice(choice === "LOCAL"
        ? "La version locale a été enregistrée comme une nouvelle révision."
        : "La version distante a été conservée.");
      window.dispatchEvent(new Event("memokit-sync-request"));
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Le conflit n’a pas pu être résolu.");
    } finally {
      setSavingId("");
    }
  }

  async function retryFailed(operation: OfflineQueueOperation) {
    const store = window.MemoKitOfflineStore;
    if (!store) return;
    setSavingId(operation.id);
    setError("");
    setNotice("");
    try {
      await store.retryFailedOperation(ownerId, operation.id);
      setNotice("Une nouvelle tentative a été ajoutée à la file de synchronisation.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "L’opération n’a pas pu être retentée.");
    } finally {
      setSavingId("");
    }
  }

  const syncStatus = syncState?.status;
  const statusText = syncStatus === "synced"
    ? "Synchronisé"
    : syncStatus === "syncing" ? "Synchronisation en cours"
      : syncStatus === "offline" ? "Hors ligne"
        : syncStatus === "revoked" ? "Cet appareil est révoqué"
          : syncStatus === "error" ? "Une erreur de synchronisation demande votre attention"
            : "En attente de synchronisation";

  return (
    <section className="settings-section panel sync-settings" id="synchronisation">
      <div className="settings-section-heading">
        <div><h2>Synchronisation multiappareils</h2><p>{statusText}. Seuls les mémos, leurs tags et leurs favoris sont synchronisés.</p></div>
      </div>
      {error && <p className="settings-status settings-error" role="alert">{error}</p>}
      {notice && <p className="settings-status settings-success" role="status">{notice}</p>}
      {loading && <p className="settings-status">Chargement des appareils et des conflits…</p>}

      <div className="sync-device-list" aria-label="Appareils associés">
        {!loading && devices.length === 0 && <p>Aucun appareil n’est encore enregistré. Une première synchronisation l’ajoutera à cette liste.</p>}
        {devices.map((device) => (
          <article className="sync-device-card" key={device.deviceId}>
            <div className="sync-device-meta">
              <strong>{device.name}{device.deviceId === currentDeviceId ? " · Cet appareil" : ""}</strong>
              <span>{device.revokedAt ? "Révoqué" : "Actif"} · Dernière activité : {displayDate(device.lastSeenAt)}</span>
              <span>Dernière synchronisation : {displayDate(device.lastSyncedAt)}</span>
            </div>
            <form className="sync-device-form" onSubmit={(event) => void renameDevice(event, device)}>
              <label className="sr-only" htmlFor={`device-name-${device.deviceId}`}>Nom de l’appareil</label>
              <input
                id={`device-name-${device.deviceId}`}
                value={names[device.deviceId] ?? device.name}
                maxLength={80}
                onChange={(event) => setNames((current) => ({ ...current, [device.deviceId]: event.target.value }))}
                disabled={Boolean(device.revokedAt) || savingId === device.deviceId}
              />
              <button className="button button-secondary button-small" type="submit" disabled={Boolean(device.revokedAt) || savingId === device.deviceId}>
                Renommer
              </button>
              {!device.revokedAt && (
                <button className="button button-danger button-small" type="button" onClick={() => void revokeDevice(device)} disabled={savingId === device.deviceId}>
                  Révoquer
                </button>
              )}
            </form>
          </article>
        ))}
      </div>

      <div className="sync-conflict-list">
        <h3>Conflits à résoudre ({conflicts.length})</h3>
        {conflicts.length === 0 && <p>Aucun conflit en attente.</p>}
        {conflicts.map((conflict) => {
          const local = conflict.localMemo ?? conflict.local;
          const remote = conflict.remote;
          const isSaving = savingId === conflict.id;
          return (
            <article className="sync-conflict-card" key={conflict.id}>
              <header>
                <strong>{displayValue(local.title || remote.title)}</strong>
                <span>Révision de départ : {conflict.baseRevision} · {displayDate(conflict.createdAt)}</span>
              </header>
              <div className="sync-conflict-versions">
                <div>
                  <h4>Version locale</h4>
                  <dl>
                    <div><dt>Titre</dt><dd>{displayValue(local.title)}</dd></div>
                    <div><dt>Description</dt><dd>{displayValue(local.description)}</dd></div>
                    <div><dt>Type</dt><dd>{displayValue(local.memo_type)}</dd></div>
                    <div><dt>Tags</dt><dd>{displayValue(local.tags)}</dd></div>
                  </dl>
                  <pre>{displayValue(local.content)}</pre>
                </div>
                <div>
                  <h4>Version distante</h4>
                  <dl>
                    <div><dt>Titre</dt><dd>{displayValue(remote.title)}</dd></div>
                    <div><dt>Description</dt><dd>{displayValue(remote.description)}</dd></div>
                    <div><dt>Type</dt><dd>{displayValue(remote.memo_type)}</dd></div>
                    <div><dt>Tags</dt><dd>{displayValue(remote.tags)}</dd></div>
                  </dl>
                  <pre>{displayValue(remote.content)}</pre>
                </div>
              </div>
              {conflict.operation === "DELETE" && <p>La version locale demande la suppression logique de ce mémo.</p>}
              <div className="sync-conflict-actions">
                <button className="button button-primary button-small" type="button" onClick={() => void resolveConflict(conflict, "LOCAL")} disabled={isSaving}>
                  Conserver la version locale
                </button>
                <button className="button button-secondary button-small" type="button" onClick={() => void resolveConflict(conflict, "REMOTE")} disabled={isSaving}>
                  Conserver la version distante
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <div className="sync-failed-list">
        <h3>Opérations en échec ({failedOperations.length})</h3>
        {failedOperations.length === 0 && <p>Aucune opération en échec.</p>}
        {failedOperations.map((operation) => (
          <article className="sync-failed-card" key={operation.id}>
            <div>
              <strong>{typeof operation.payload.title === "string" ? operation.payload.title : operation.operation}</strong>
              <span>{operation.operation} · {operation.error || "Erreur inconnue"}</span>
            </div>
            <button
              className="button button-secondary button-small"
              type="button"
              onClick={() => void retryFailed(operation)}
              disabled={savingId === operation.id}
            >
              Retenter
            </button>
          </article>
        ))}
      </div>
      <p className="settings-status">
        L’identifiant d’appareil sert à suivre cette installation, mais ne remplace jamais la session Supabase. Les données IndexedDB ne sont pas chiffrées automatiquement.
      </p>
    </section>
  );
}

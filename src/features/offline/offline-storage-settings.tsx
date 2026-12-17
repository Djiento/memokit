"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

type LocalStorageStats = {
  memoCount: number;
  pendingCount: number;
  usage: number | null;
  quota: number | null;
};

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function OfflineStorageSettings({ ownerId }: { ownerId: string }) {
  const [stats, setStats] = useState<LocalStorageStats | null>(null);
  const [error, setError] = useState("");
  const [clearing, setClearing] = useState(false);

  const refresh = useCallback(async () => {
    const store = window.MemoKitOfflineStore;
    if (!store) {
      setError("Le stockage local n’est pas disponible dans ce navigateur.");
      return;
    }
    try {
      const [memos, queue, estimate] = await Promise.all([
        store.getMemos(ownerId),
        store.getQueue(ownerId),
        store.getStorageEstimate(),
      ]);
      setStats({
        memoCount: memos.filter((memo) => !memo.deleted_at).length,
        pendingCount: queue.filter((operation) => operation.status !== "PROCESSING").length,
        usage: estimate?.usage ?? null,
        quota: estimate?.quota ?? null,
      });
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de lire les données locales.");
    }
  }, [ownerId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    window.addEventListener("memokit-offline-changed", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("memokit-offline-changed", refresh);
    };
  }, [refresh]);

  const clearLocalData = async () => {
    if (!window.confirm("Effacer les mémos et opérations conservés sur cet appareil ? Les données Supabase ne seront pas modifiées.")) return;
    const store = window.MemoKitOfflineStore;
    if (!store) {
      setError("Le stockage local n’est pas disponible dans ce navigateur.");
      return;
    }
    setClearing(true);
    try {
      await store.clearAll();
      setStats({ memoCount: 0, pendingCount: 0, usage: null, quota: null });
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Les données locales n’ont pas pu être effacées.");
    } finally {
      setClearing(false);
    }
  };

  return (
    <section className="settings-section panel" id="hors-ligne">
      <div className="settings-section-heading">
        <div><h2>Mode hors ligne</h2><p>Données privées conservées uniquement dans ce navigateur.</p></div>
      </div>
      <div className="settings-card offline-storage-settings">
        <dl>
          <div><dt>Mémos disponibles hors ligne</dt><dd>{stats?.memoCount ?? "—"}</dd></div>
          <div><dt>Opérations locales en attente</dt><dd>{stats?.pendingCount ?? "—"}</dd></div>
          <div><dt>Espace utilisé par le site</dt><dd>{stats?.usage === null || stats?.usage === undefined ? "Non communiqué" : formatBytes(stats.usage)}</dd></div>
          <div><dt>Quota estimé</dt><dd>{stats?.quota === null || stats?.quota === undefined ? "Non communiqué" : formatBytes(stats.quota)}</dd></div>
        </dl>
        <p>Les données locales ne sont pas chiffrées automatiquement. Une déconnexion efface les données privées de cet appareil. Les modifications restent locales : la synchronisation sera ajoutée dans une phase ultérieure.</p>
        {error && <p className="settings-status settings-error" role="alert">{error}</p>}
        <button className="button button-danger" type="button" onClick={clearLocalData} disabled={clearing}>
          <Trash2 size={15} /> {clearing ? "Effacement…" : "Effacer les données locales"}
        </button>
      </div>
    </section>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export function PwaInstallButton() {
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    const updateInstalled = () => {
      setInstalled(standaloneQuery.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
      setReady(true);
    };
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setMessage("MemoKit est installée sur cet appareil.");
    };

    updateInstalled();
    standaloneQuery.addEventListener("change", updateInstalled);
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      standaloneQuery.removeEventListener("change", updateInstalled);
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const result = await installPrompt.userChoice;
      setMessage(result.outcome === "accepted"
        ? "Demande d’installation acceptée. Le navigateur terminera l’installation."
        : "Installation annulée dans le navigateur.");
      setInstallPrompt(null);
    } catch {
      setMessage("Le navigateur n’a pas pu démarrer l’installation. Utilisez son menu d’installation.");
      setInstallPrompt(null);
    }
  };

  if (!ready || installed) return null;
  if (installPrompt) {
    return (
      <button className="button button-secondary button-small" type="button" onClick={install}>
        Installer MemoKit
      </button>
    );
  }

  const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const instruction = isAppleMobile
    ? "Dans Safari, touchez Partager puis Ajouter à l’écran d’accueil."
    : /Android/i.test(navigator.userAgent)
      ? "Ouvrez le menu du navigateur puis choisissez Installer l’application ou Ajouter à l’écran d’accueil."
      : "Ouvrez le menu de votre navigateur et choisissez Installer MemoKit ou Installer cette application. Cette option dépend du navigateur.";

  return (
    <details className="pwa-install-help">
      <summary className="button button-secondary button-small">Installer MemoKit</summary>
      <p>{instruction}</p>
      {message && <span role="status">{message}</span>}
    </details>
  );
}

export function OfflineStatus() {
  const [online, setOnline] = useState(true);
  const [localMemoCount, setLocalMemoCount] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [storageError, setStorageError] = useState("");
  const [updateReady, setUpdateReady] = useState<ServiceWorker | null>(null);
  const [updating, setUpdating] = useState(false);
  const reloadAfterUpdate = useRef(false);
  const connectionCheck = useRef(0);

  const refreshCounts = useCallback(async () => {
    const store = window.MemoKitOfflineStore;
    if (!store) return;
    const ownerId = store.activeAccountId();
    if (!ownerId) {
      setLocalMemoCount(0);
      setPendingCount(0);
      return;
    }
    try {
      const [memos, queue] = await Promise.all([store.getMemos(ownerId), store.getQueue(ownerId)]);
      setLocalMemoCount(memos.filter((memo) => !memo.deleted_at).length);
      setPendingCount(queue.filter((operation) => operation.status === "PENDING" || operation.status === "FAILED" || operation.status === "CONFLICT").length);
      setStorageError("");
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : "Le stockage local est indisponible.");
    }
  }, []);

  useEffect(() => {
    const updateConnection = () => {
      const checkId = ++connectionCheck.current;
      if (!navigator.onLine) {
        setOnline(false);
        return;
      }
      void fetch("/sw.js", { method: "HEAD", cache: "no-store" })
        .then((response) => {
          if (checkId === connectionCheck.current) setOnline(response.ok);
        })
        .catch(() => {
          if (checkId === connectionCheck.current) setOnline(false);
        });
    };
    const showStorageError = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      setStorageError(detail?.message || "Les données n’ont pas pu être enregistrées localement.");
    };
    updateConnection();
    const countRefreshTimer = window.setTimeout(() => void refreshCounts(), 0);
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    window.addEventListener("memokit-offline-changed", refreshCounts);
    window.addEventListener("memokit-offline-error", showStorageError);

    let active = true;
    let controllerChangeHandler: (() => void) | null = null;
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((registration) => {
          if (!active) return;
          if (registration.waiting && navigator.serviceWorker.controller) setUpdateReady(registration.waiting);
          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            installing?.addEventListener("statechange", () => {
              if (active && installing.state === "installed" && navigator.serviceWorker.controller) {
                setUpdateReady(registration.waiting);
              }
            });
          });
          return registration.update();
        })
        .catch((error: unknown) => {
          if (active) setStorageError(error instanceof Error ? error.message : "Le service worker n’a pas pu être installé.");
        });

      controllerChangeHandler = () => {
        if (reloadAfterUpdate.current) window.location.reload();
      };
      navigator.serviceWorker.addEventListener("controllerchange", controllerChangeHandler);
    }

    return () => {
      active = false;
      window.clearTimeout(countRefreshTimer);
      if (controllerChangeHandler && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("controllerchange", controllerChangeHandler);
      }
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
      window.removeEventListener("memokit-offline-changed", refreshCounts);
      window.removeEventListener("memokit-offline-error", showStorageError);
    };
  }, [refreshCounts]);

  const applyUpdate = () => {
    if (!updateReady) return;
    reloadAfterUpdate.current = true;
    setUpdating(true);
    updateReady.postMessage({ type: "APPLY_UPDATE" });
  };

  return (
    <div className={`offline-status-banner${online ? "" : " is-offline"}`} role="status" aria-live="polite">
      <div>
        <strong>{online ? "En ligne" : "Hors ligne"}</strong>
        <span>
          {localMemoCount === null
            ? "Vérification du stockage local…"
            : `${localMemoCount} mémo(s) disponibles hors ligne`}
          {pendingCount !== null && ` · ${pendingCount} modification(s) en attente`}
        </span>
        {storageError && <span className="offline-status-error">{storageError}</span>}
      </div>
      {updateReady && (
        <button className="button button-secondary button-small" type="button" onClick={applyUpdate} disabled={updating}>
          {updating ? "Mise à jour…" : "Recharger pour mettre à jour"}
        </button>
      )}
    </div>
  );
}

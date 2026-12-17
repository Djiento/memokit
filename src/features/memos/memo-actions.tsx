"use client";

import { useFormStatus } from "react-dom";
import { useState } from "react";
import { Heart, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";

import { deleteMemoAction, toggleFavoriteAction } from "@/app/actions/memos";

function FavoriteSubmit({ active }: { active: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className={`memo-icon-action ${active ? "is-favorite" : ""}`} type="submit" disabled={pending} aria-label={active ? "Retirer des favoris" : "Ajouter aux favoris"}>
      <Heart size={16} fill={active ? "currentColor" : "none"} />
    </button>
  );
}

function dispatchOfflineError(error: unknown) {
  const message = error instanceof Error ? error.message : "L’opération locale a échoué.";
  window.dispatchEvent(new CustomEvent("memokit-offline-error", { detail: { message } }));
}

export function FavoriteButton({ memoId, ownerId, active }: { memoId: string; ownerId: string; active: boolean }) {
  const [isFavorite, setIsFavorite] = useState(active);
  return (
    <form
      action={toggleFavoriteAction}
      onSubmit={(event) => {
        if (navigator.onLine) return;
        event.preventDefault();
        const next = !isFavorite;
        const store = window.MemoKitOfflineStore;
        if (!store) {
          dispatchOfflineError(new Error("Le stockage hors ligne est indisponible."));
          return;
        }
        store.setFavorite(ownerId, memoId, next)
          .then(() => setIsFavorite(next))
          .catch(dispatchOfflineError);
      }}
    >
      <input type="hidden" name="memoId" value={memoId} />
      <FavoriteSubmit active={isFavorite} />
    </form>
  );
}

function DeleteSubmit() {
  const { pending } = useFormStatus();
  return (
    <button className="button button-danger" type="submit" disabled={pending}>
      <Trash2 size={15} /> {pending ? "Suppression…" : "Supprimer"}
    </button>
  );
}

export function DeleteMemoButton({ memoId, ownerId }: { memoId: string; ownerId: string }) {
  const [pending, setPending] = useState(false);
  const router = useRouter();
  return (
    <form
      action={deleteMemoAction}
      onSubmit={(event) => {
        if (!window.confirm("Mettre ce mémo à la corbeille ? Il ne sera plus affiché dans votre bibliothèque.")) {
          event.preventDefault();
          return;
        }
        if (!navigator.onLine) {
          event.preventDefault();
          setPending(true);
          const store = window.MemoKitOfflineStore;
          if (!store) {
            setPending(false);
            dispatchOfflineError(new Error("Le stockage hors ligne est indisponible."));
            return;
          }
          store.deleteMemo(ownerId, memoId)
            .then(() => {
              if (navigator.onLine) {
                router.push("/memos");
                return;
              }
              // A full navigation lets the service worker serve the standalone offline shell.
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              window.location.assign("/memos");
            })
            .catch((error: unknown) => {
              setPending(false);
              dispatchOfflineError(error);
            });
        }
      }}
    >
      <input type="hidden" name="memoId" value={memoId} />
      {pending ? <button className="button button-danger" type="button" disabled><Trash2 size={15} /> Suppression locale…</button> : <DeleteSubmit />}
    </form>
  );
}

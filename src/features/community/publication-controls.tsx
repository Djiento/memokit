"use client";

import { useState, useTransition } from "react";
import { Copy, Eye, EyeOff, Link2, Lock } from "lucide-react";

import { revokeUnlistedShare, setMemoCommunityVisibility } from "@/app/actions/community";
import type { MemoVisibility } from "@/features/memos/types";

export function PublicationControls({ memoId, visibility }: { memoId: string; visibility: MemoVisibility }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function changeVisibility(next: "PRIVATE" | "UNLISTED" | "PUBLIC") {
    startTransition(async () => {
      setMessage("");
      const result = await setMemoCommunityVisibility(memoId, next);
      if (!result.ok) setMessage(result.message ?? "Une erreur est survenue.");
      else if ("token" in result) {
        const link = `${window.location.origin}/communaute/memos/${memoId}?share=${result.token}`;
        try {
          await navigator.clipboard.writeText(link);
          setMessage("Lien non répertorié créé et copié. Il remplacera les anciens liens.");
        } catch {
          window.prompt("Lien non répertorié", link);
          setMessage("Lien non répertorié créé.");
        }
      } else {
        setMessage(result.message);
      }
    });
  }

  function revoke() {
    if (!window.confirm("Révoquer le lien et rendre ce mémo privé ?")) return;
    startTransition(async () => {
      const result = await revokeUnlistedShare(memoId);
      setMessage(result.message);
    });
  }

  return (
    <div className="publication-controls">
      <div className="publication-actions">
        {visibility !== "PUBLIC" && (
          <button className="button button-primary button-small" type="button" disabled={pending} onClick={() => changeVisibility("PUBLIC")}>
            <Eye size={14} /> Publier
          </button>
        )}
        {visibility !== "UNLISTED" && (
          <button className="button button-secondary button-small" type="button" disabled={pending} onClick={() => changeVisibility("UNLISTED")}>
            <Link2 size={14} /> Lien privé
          </button>
        )}
        {visibility === "PUBLIC" && (
          <button className="button button-secondary button-small" type="button" disabled={pending} onClick={() => changeVisibility("PRIVATE")}>
            <EyeOff size={14} /> Retirer
          </button>
        )}
        {visibility === "UNLISTED" && (
          <>
            <button className="button button-secondary button-small" type="button" disabled={pending} onClick={() => changeVisibility("UNLISTED")}>
              <Copy size={14} /> Régénérer
            </button>
            <button className="button button-secondary button-small" type="button" disabled={pending} onClick={revoke}>
              <Lock size={14} /> Révoquer
            </button>
          </>
        )}
      </div>
      {message && <p className="community-status" role="status">{message}</p>}
    </div>
  );
}

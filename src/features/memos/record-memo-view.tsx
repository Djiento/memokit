"use client";

import { useEffect, useRef } from "react";

import { recordMemoViewAction } from "@/app/actions/memos";

export function RecordMemoView({ memoId, ownerId }: { memoId: string; ownerId: string }) {
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const store = window.MemoKitOfflineStore;
    if (store) void store.recordView(ownerId, memoId).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "La consultation n’a pas pu être enregistrée localement.";
      window.dispatchEvent(new CustomEvent("memokit-offline-error", { detail: { message } }));
    });
    if (navigator.onLine) formRef.current?.requestSubmit();
  }, [memoId, ownerId]);

  return (
    <form action={recordMemoViewAction} ref={formRef} hidden>
      <input type="hidden" name="memoId" value={memoId} />
    </form>
  );
}

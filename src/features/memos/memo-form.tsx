"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";

import type { MemoOptions, MemoType, MemoVisibility } from "@/features/memos/types";
import { MemoContentField } from "@/features/memos/memo-content";
import { memoSchema, normalizeMemoTags, type MemoFormState } from "@/features/memos/validation";
import type { OfflineMemoRow } from "@/features/offline/store";

type Action = (state: MemoFormState, formData: FormData) => Promise<MemoFormState>;

const memoTypes: { value: MemoType; label: string }[] = [
  { value: "COMMAND", label: "Commande" },
  { value: "CODE", label: "Code" },
  { value: "CONFIGURATION", label: "Configuration" },
  { value: "PROCEDURE", label: "Procédure" },
  { value: "NOTE", label: "Note" },
  { value: "SQL", label: "SQL" },
  { value: "SHORTCUT", label: "Raccourci clavier" },
];

export function MemoForm({
  action,
  ownerId,
  memoId,
  offlineInitialMemo,
  options,
  initial,
  submitLabel,
}: {
  action: Action;
  ownerId: string;
  memoId?: string;
  offlineInitialMemo?: OfflineMemoRow;
  options: MemoOptions;
  initial?: {
    title: string;
    description: string;
    memoType: MemoType;
    content: string;
    codeLanguage: string;
    categoryId: string;
    technologyId: string;
    collectionId: string;
    visibility: MemoVisibility;
    tags: string;
  };
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState<MemoFormState, FormData>(action, {});
  const [, startTransition] = useTransition();
  const [memoType, setMemoType] = useState<MemoType>(initial?.memoType ?? "NOTE");
  const [content, setContent] = useState(initial?.content ?? "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [technologyId, setTechnologyId] = useState(initial?.technologyId ?? "");
  const [collectionId, setCollectionId] = useState(initial?.collectionId ?? "");
  const [codeLanguage, setCodeLanguage] = useState(initial?.codeLanguage ?? "");
  const [isOffline, setIsOffline] = useState(false);
  const [offlineSaving, setOfflineSaving] = useState(false);
  const [offlineError, setOfflineError] = useState<string | null>(null);
  const [offlineFieldErrors, setOfflineFieldErrors] = useState<Record<string, string[]>>({});
  const [checkingSession, setCheckingSession] = useState(false);
  const submitLock = useRef(false);
  const technologies = useMemo(
    () => options.technologies.filter((technology) => technology.category_id === categoryId),
    [categoryId, options.technologies],
  );
  const collections = useMemo(
    () => options.collections.filter((collection) => collection.technology_id === technologyId),
    [technologyId, options.collections],
  );

  useEffect(() => {
    const updateConnection = () => setIsOffline(!navigator.onLine);
    updateConnection();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);

  async function saveOffline(formData: FormData, sessionState?: "expired" | "unavailable") {
    setOfflineError(null);
    setOfflineFieldErrors({});
    const parsed = memoSchema.safeParse({
      title: formData.get("title"),
      description: formData.get("description"),
      memoType: formData.get("memoType"),
      content: formData.get("content"),
      codeLanguage: formData.get("codeLanguage"),
      categoryId: formData.get("categoryId"),
      technologyId: formData.get("technologyId"),
      collectionId: formData.get("collectionId"),
      visibility: formData.get("visibility"),
      tags: formData.get("tags"),
    });
    if (!parsed.success) {
      setOfflineFieldErrors(parsed.error.flatten().fieldErrors);
      setOfflineError("Vérifiez les champs signalés avant l’enregistrement local.");
      return;
    }

    const store = window.MemoKitOfflineStore;
    if (!store || !crypto.randomUUID) {
      setOfflineError("Le stockage local ou la génération sécurisée d’identifiants n’est pas disponible.");
      return;
    }

    setOfflineSaving(true);
    try {
      const current = memoId ? await store.getMemo(ownerId, memoId) : null;
      const previous = current ?? offlineInitialMemo;
      if (memoId && !previous) {
        setOfflineError("Ce mémo n’est pas disponible dans le stockage local. Ouvrez-le en ligne avant la prochaine coupure réseau.");
        return;
      }

      const technology = options.technologies.find((item) => item.id === parsed.data.technologyId);
      const category = options.categories.find((item) => item.id === parsed.data.categoryId);
      const collection = parsed.data.collectionId
        ? options.collections.find((item) => item.id === parsed.data.collectionId)
        : null;
      if (!technology || !category || technology.category_id !== category.id ||
        (parsed.data.collectionId && collection?.technology_id !== technology.id)) {
        setOfflineError("Les associations sélectionnées ne sont pas disponibles hors ligne.");
        return;
      }

      const normalizedTags = normalizeMemoTags(parsed.data.tags);
      if ("error" in normalizedTags) {
        setOfflineError(normalizedTags.error);
        return;
      }
      const existingTags = [...options.tags, ...((previous?.tags as MemoOptions["tags"] | undefined) ?? [])];
      const tags = normalizedTags.tags.map(({ name, slug }) => {
        const existing = existingTags.find((tag) => tag.slug === slug);
        return { id: existing?.id ?? crypto.randomUUID(), name, slug, color: existing?.color ?? null };
      });

      const now = new Date().toISOString();
      const localMemo: OfflineMemoRow = {
        ...previous,
        id: previous?.id ?? crypto.randomUUID(),
        client_id: previous?.client_id ?? crypto.randomUUID(),
        owner_id: ownerId,
        title: parsed.data.title,
        description: parsed.data.description || null,
        memo_type: parsed.data.memoType,
        content: parsed.data.content,
        code_language: parsed.data.codeLanguage || null,
        technology_id: technology.id,
        collection_id: collection?.id ?? null,
        visibility: parsed.data.visibility,
        published_at: parsed.data.visibility === "PUBLIC" ? now : null,
        created_at: previous?.created_at ?? now,
        updated_at: now,
        deleted_at: null,
        revision: (typeof previous?.revision === "number" ? previous.revision : 0) + 1,
        category,
        technology,
        collection,
        tags,
        isFavorite: previous?.isFavorite === true,
      };
      await store.saveMemo(ownerId, localMemo, memoId ? "UPDATE" : "CREATE");
      const localRoute = `/memos/${localMemo.id}`;
      const params = new URLSearchParams({ path: localRoute });
      if (sessionState) params.set("session", sessionState);
      window.location.assign(
        new URL(`/pwa/offline.html?${params.toString()}`, window.location.origin).toString(),
      );
    } catch (error) {
      setOfflineError(error instanceof Error ? error.message : "Le mémo n’a pas pu être enregistré localement.");
    } finally {
      setOfflineSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current || pending || offlineSaving) return;
    submitLock.current = true;
    setCheckingSession(true);
    setOfflineError(null);

    try {
      const formData = new FormData(event.currentTarget);
      if (!navigator.onLine) {
        await saveOffline(formData);
        return;
      }

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 4000);
      let response: Response;
      try {
        response = await fetch("/api/session", {
          cache: "no-store",
          signal: controller.signal,
        });
      } catch (error) {
        if (
          error instanceof TypeError ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          await saveOffline(formData);
          return;
        }
        throw error;
      } finally {
        window.clearTimeout(timeout);
      }

      if (response.status === 204) {
        startTransition(() => formAction(formData));
        return;
      }
      if (response.status === 401 || response.status === 503) {
        await saveOffline(formData, response.status === 401 ? "expired" : "unavailable");
        return;
      }

      setOfflineError("La session n’a pas pu être vérifiée. Le formulaire est conservé; réessayez.");
    } catch (error) {
      setOfflineError(error instanceof Error ? error.message : "La vérification de la session a échoué.");
    } finally {
      submitLock.current = false;
      setCheckingSession(false);
    }
  }

  return (
    <form action={formAction} className="memo-form" onSubmit={handleSubmit}>
      {(state.message || offlineError) && <div className="memo-form-alert" role="alert">{offlineError || state.message}</div>}
      {isOffline && <p className="memo-form-alert" role="status">Hors ligne : ce formulaire enregistre uniquement sur cet appareil. Rien ne sera envoyé à Supabase.</p>}
      {options.technologies.length === 0 && (
        <div className="memo-form-alert" role="status">
          Aucune technologie active n’est disponible. Ajoutez-en une depuis la page Technologies avant de créer un mémo.
          <Link href="/technologies"> Ouvrir Technologies</Link>
        </div>
      )}
      <div className="memo-form-grid">
        <div className="memo-form-main">
          <label htmlFor="title">Titre <span aria-hidden="true">*</span></label>
          <input id="title" name="title" defaultValue={initial?.title} maxLength={200} required />
          {(state.errors?.title ?? offlineFieldErrors.title) && <p className="memo-form-error">{(state.errors?.title ?? offlineFieldErrors.title)?.[0]}</p>}

          <label htmlFor="description">Description</label>
          <textarea id="description" name="description" defaultValue={initial?.description} rows={3} maxLength={2000} />
          {(state.errors?.description ?? offlineFieldErrors.description) && <p className="memo-form-error">{(state.errors?.description ?? offlineFieldErrors.description)?.[0]}</p>}

          <label htmlFor="memoType">Type de mémo <span aria-hidden="true">*</span></label>
          <select
            id="memoType"
            name="memoType"
            value={memoType}
            onChange={(event) => setMemoType(event.target.value as MemoType)}
            required
          >
            {memoTypes.map((type) => <option value={type.value} key={type.value}>{type.label}</option>)}
          </select>

          {(memoType === "COMMAND" || memoType === "CODE" || memoType === "CONFIGURATION" || memoType === "SQL") && (
            <>
              <label htmlFor="codeLanguage">Langage ou environnement</label>
              <input
                id="codeLanguage"
                name="codeLanguage"
                value={codeLanguage}
                onChange={(event) => setCodeLanguage(event.target.value)}
                maxLength={80}
                placeholder={memoType === "SQL" ? "PostgreSQL" : memoType === "COMMAND" ? "Bash, PowerShell…" : "TypeScript, JSON…"}
              />
            </>
          )}
          <MemoContentField
            memoType={memoType}
            value={content}
            codeLanguage={codeLanguage}
            onChange={setContent}
            error={state.errors?.content?.[0] ?? offlineFieldErrors.content?.[0]}
          />
          {memoType === "CONFIGURATION" && (
            <p className="memo-form-alert">
              Ne collez pas de secrets réels (clés API, mots de passe ou tokens). Utilisez des placeholders comme <code>YOUR_API_KEY</code>.
            </p>
          )}
        </div>

        <aside className="memo-form-side">
          <label htmlFor="categoryId">Catégorie <span aria-hidden="true">*</span></label>
          <select
            id="categoryId"
            name="categoryId"
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value);
              setTechnologyId("");
              setCollectionId("");
            }}
            required
          >
            <option value="">Choisir une catégorie</option>
            {options.categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
          </select>
          {(state.errors?.categoryId ?? offlineFieldErrors.categoryId) && <p className="memo-form-error">{(state.errors?.categoryId ?? offlineFieldErrors.categoryId)?.[0]}</p>}

          <label htmlFor="technologyId">Technologie <span aria-hidden="true">*</span></label>
          <select
            id="technologyId"
            name="technologyId"
            value={technologyId}
            onChange={(event) => {
              setTechnologyId(event.target.value);
              setCollectionId("");
            }}
            disabled={!categoryId}
            required
          >
            <option value="">Choisir une technologie</option>
            {technologies.map((technology) => <option value={technology.id} key={technology.id}>{technology.name}</option>)}
          </select>
          {state.errors?.technologyId && <p className="memo-form-error">{state.errors.technologyId[0]}</p>}

          <label htmlFor="collectionId">Collection <span className="memo-optional">(facultatif)</span></label>
          <select
            id="collectionId"
            name="collectionId"
            value={collectionId}
            onChange={(event) => setCollectionId(event.target.value)}
            disabled={!technologyId}
          >
            <option value="">Aucune collection</option>
            {collections.map((collection) => <option value={collection.id} key={collection.id}>{collection.name}</option>)}
          </select>

          <label htmlFor="tags">Tags <span className="memo-optional">(séparés par des virgules)</span></label>
          <input id="tags" name="tags" list="memo-tag-options" defaultValue={initial?.tags} placeholder="ex. react, astuces" maxLength={1000} />
          <datalist id="memo-tag-options">
            {options.tags.map((tag) => <option value={tag.name} key={tag.id} />)}
          </datalist>

          <label htmlFor="visibility">Visibilité</label>
          <select id="visibility" name="visibility" defaultValue={initial?.visibility ?? "PRIVATE"}>
            <option value="PRIVATE">Privé</option>
            <option value="UNLISTED">Non répertorié (reste privé)</option>
            <option value="PUBLIC">Public</option>
          </select>
          <p className="memo-field-hint">Un mémo non répertorié ne devient pas partageable par lien. Les contenus publics sont visibles par tous.</p>
        </aside>
      </div>

      <div className="memo-form-footer">
        <Link className="button button-secondary" href="/memos">Annuler</Link>
        <button className="button button-primary" type="submit" disabled={pending || offlineSaving || checkingSession || options.technologies.length === 0}>
          {pending || offlineSaving || checkingSession ? "Vérification et enregistrement…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

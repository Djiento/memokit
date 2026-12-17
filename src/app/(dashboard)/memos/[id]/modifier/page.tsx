import { notFound } from "next/navigation";
import { z } from "zod";

import { updateMemoAction } from "@/app/actions/memos";
import { MemoForm } from "@/features/memos/memo-form";
import { MemoOptionsSnapshot, MemoRowsSnapshot } from "@/features/offline/memo-snapshot";
import { getAuthenticatedMemoContext, getMemoOptions } from "@/features/memos/server";

export default async function EditMemoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase, user } = await getAuthenticatedMemoContext();
  const { data: memo, error } = await supabase
    .from("memos")
    .select("*")
    .eq("id", id)
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error("Impossible de charger ce mémo.");
  if (!memo) notFound();

  const [options, technologyResult, tagLinksResult, favoriteResult] = await Promise.all([
    getMemoOptions(user.id),
    supabase.from("technologies").select("category_id").eq("id", memo.technology_id).maybeSingle(),
    supabase.from("memo_tags").select("tag_id").eq("memo_id", memo.id).eq("owner_id", user.id),
    supabase.from("favorites").select("id").eq("memo_id", memo.id).eq("owner_id", user.id).maybeSingle(),
  ]);
  if (technologyResult.error || tagLinksResult.error || favoriteResult.error) throw new Error("Impossible de charger les associations du mémo.");
  const tagIds = tagLinksResult.data.map((link) => link.tag_id);
  const tagsResult = tagIds.length
    ? await supabase.from("tags").select("id, name, slug, color").eq("owner_id", user.id).in("id", tagIds)
    : { data: [], error: null };
  if (tagsResult.error) throw new Error("Impossible de charger les tags du mémo.");
  const updateAction = updateMemoAction.bind(null, memo.id);
  const offlineInitialMemo = {
    ...memo,
    category: options.categories.find((category) => category.id === technologyResult.data?.category_id) ?? null,
    technology: options.technologies.find((technology) => technology.id === memo.technology_id) ?? null,
    collection: options.collections.find((collection) => collection.id === memo.collection_id) ?? null,
    tags: tagsResult.data,
    isFavorite: Boolean(favoriteResult.data),
  };

  return (
    <div className="page-stack">
      <MemoOptionsSnapshot ownerId={user.id} options={options} />
      <MemoRowsSnapshot ownerId={user.id} memos={[offlineInitialMemo]} />
      <div className="page-heading"><div><div className="eyebrow">BIBLIOTHÈQUE</div><h1>Modifier le mémo</h1><p>Les changements sont ajoutés automatiquement à l’historique.</p></div></div>
      <section className="panel memo-form-panel">
        <MemoForm
          action={updateAction}
          ownerId={user.id}
          memoId={memo.id}
          offlineInitialMemo={offlineInitialMemo}
          options={options}
          submitLabel="Enregistrer les modifications"
          initial={{
            title: memo.title,
            description: memo.description ?? "",
            memoType: memo.memo_type,
            content: memo.content,
            codeLanguage: memo.code_language ?? "",
            categoryId: technologyResult.data?.category_id ?? "",
            technologyId: memo.technology_id,
            collectionId: memo.collection_id ?? "",
            visibility: memo.visibility,
            tags: tagsResult.data.map((tag) => tag.name).join(", "),
          }}
        />
      </section>
    </div>
  );
}

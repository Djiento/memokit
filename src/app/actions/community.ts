"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";

async function authenticatedRpc() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return supabase;
}

export async function toggleCommunityLike(memoId: string) {
  const rpc = await authenticatedRpc();
  if (!rpc) return { ok: false, message: "Connectez-vous pour aimer cette publication." };
  const { data, error } = await rpc.rpc("community_toggle_like", { p_memo_id: memoId });
  if (error) return { ok: false, message: "Impossible de modifier votre appréciation." };
  revalidatePath(`/communaute/memos/${memoId}`);
  return { ok: true, data };
}

export async function toggleCommunitySaved(memoId: string) {
  const rpc = await authenticatedRpc();
  if (!rpc) return { ok: false, message: "Connectez-vous pour enregistrer cette publication." };
  const { data, error } = await rpc.rpc("community_toggle_saved", { p_memo_id: memoId });
  if (error) return { ok: false, message: "Impossible de modifier vos favoris communautaires." };
  revalidatePath(`/communaute/memos/${memoId}`);
  revalidatePath("/favoris");
  return { ok: true, data };
}

const commentSchema = z.object({
  memoId: z.uuid(),
  body: z.string().trim().min(1, "Le commentaire ne peut pas être vide.").max(2000),
});

export async function addCommunityComment(input: unknown) {
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Commentaire invalide." };
  const rpc = await authenticatedRpc();
  if (!rpc) return { ok: false, message: "Connectez-vous pour commenter." };
  const { error } = await rpc.rpc("community_add_comment", {
    p_memo_id: parsed.data.memoId,
    p_body: parsed.data.body,
  });
  if (error) return { ok: false, message: "Impossible d’ajouter le commentaire." };
  revalidatePath(`/communaute/memos/${parsed.data.memoId}`);
  return { ok: true, message: "Commentaire publié." };
}

const editCommentSchema = z.object({
  commentId: z.uuid(),
  body: z.string().trim().min(1).max(2000),
});

export async function updateCommunityComment(input: unknown) {
  const parsed = editCommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Commentaire invalide." };
  const rpc = await authenticatedRpc();
  if (!rpc) return { ok: false, message: "Connectez-vous pour modifier ce commentaire." };
  const { data, error } = await rpc.rpc("community_update_comment", {
    p_comment_id: parsed.data.commentId,
    p_body: parsed.data.body,
  });
  if (error || data !== true) return { ok: false, message: "Vous ne pouvez modifier que votre commentaire." };
  revalidatePath("/communaute");
  return { ok: true, message: "Commentaire modifié." };
}

export async function deleteCommunityComment(commentId: string) {
  const parsed = z.uuid().safeParse(commentId);
  if (!parsed.success) return { ok: false, message: "Commentaire invalide." };
  const rpc = await authenticatedRpc();
  if (!rpc) return { ok: false, message: "Connectez-vous pour supprimer ce commentaire." };
  const { data, error } = await rpc.rpc("community_delete_comment", { p_comment_id: parsed.data });
  if (error || data !== true) return { ok: false, message: "Vous ne pouvez supprimer que votre commentaire." };
  revalidatePath("/communaute");
  return { ok: true, message: "Commentaire supprimé." };
}

const reportSchema = z.object({
  memoId: z.uuid().nullable(),
  commentId: z.uuid().nullable(),
  reportType: z.enum(["SPAM", "CONTENU_INAPPROPRIE", "CONTENU_TROMPEUR", "VIOLATION_DROITS", "AUTRE"]),
  description: z.string().trim().max(1000).nullable(),
});

export async function reportCommunityContent(input: unknown) {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Signalement invalide." };
  if ((parsed.data.memoId === null) === (parsed.data.commentId === null)) {
    return { ok: false, message: "Sélectionnez un seul contenu à signaler." };
  }
  const rpc = await authenticatedRpc();
  if (!rpc) return { ok: false, message: "Connectez-vous pour signaler ce contenu." };
  const { error } = await rpc.rpc("community_add_report", {
    p_memo_id: parsed.data.memoId,
    p_comment_id: parsed.data.commentId,
    p_report_type: parsed.data.reportType,
    p_description: parsed.data.description,
  });
  if (error) return { ok: false, message: "Le signalement n’a pas pu être enregistré. Un signalement actif existe peut-être déjà." };
  return { ok: true, message: "Signalement transmis à l’équipe de modération." };
}

export async function createUnlistedShare(memoId: string) {
  const rpc = await authenticatedRpc();
  if (!rpc) return { ok: false, message: "Votre session a expiré." };
  const parsed = z.uuid().safeParse(memoId);
  if (!parsed.success) return { ok: false, message: "Mémo invalide." };
  const { data, error } = await rpc.rpc("community_create_unlisted_share", { p_memo_id: parsed.data });
  if (error || typeof data !== "string") return { ok: false, message: "Impossible de créer le lien de partage." };
  revalidatePath("/mes-publications");
  revalidatePath(`/memos/${parsed.data}`);
  return { ok: true, token: data };
}

export async function revokeUnlistedShare(memoId: string) {
  const rpc = await authenticatedRpc();
  if (!rpc) return { ok: false, message: "Votre session a expiré." };
  const parsed = z.uuid().safeParse(memoId);
  if (!parsed.success) return { ok: false, message: "Mémo invalide." };
  const { data, error } = await rpc.rpc("community_revoke_unlisted_share", { p_memo_id: parsed.data });
  if (error || data !== true) return { ok: false, message: "Impossible de révoquer le lien." };
  revalidatePath("/mes-publications");
  revalidatePath(`/memos/${parsed.data}`);
  return { ok: true, message: "Lien révoqué et mémo repassé en privé." };
}

export async function setMemoCommunityVisibility(memoId: string, visibility: "PRIVATE" | "UNLISTED" | "PUBLIC") {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { ok: false, message: "Votre session a expiré." };
  const parsed = z.uuid().safeParse(memoId);
  if (!parsed.success) return { ok: false, message: "Mémo invalide." };

  if (visibility === "UNLISTED") return createUnlistedShare(parsed.data);

  if (visibility === "PRIVATE") {
    const revoked = await supabase.rpc("community_revoke_unlisted_share", { p_memo_id: parsed.data });
    if (revoked.error) return { ok: false, message: "Impossible de rendre ce mémo privé." };
  } else {
    const revoked = await supabase.rpc("community_revoke_unlisted_share", { p_memo_id: parsed.data });
    if (revoked.error) return { ok: false, message: "Impossible de révoquer un ancien lien avant la publication." };
    const { error } = await supabase
      .from("memos")
      .update({ visibility: "PUBLIC", published_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", parsed.data)
      .eq("owner_id", auth.user.id)
      .is("deleted_at", null);
    if (error) return { ok: false, message: "Impossible de publier ce mémo." };
  }

  revalidatePath("/mes-publications");
  revalidatePath(`/memos/${parsed.data}`);
  revalidatePath("/communaute");
  return { ok: true, message: visibility === "PUBLIC" ? "Mémo publié." : "Mémo repassé en privé." };
}

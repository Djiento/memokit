import { createMemoAction } from "@/app/actions/memos";
import { MemoForm } from "@/features/memos/memo-form";
import { MemoOptionsSnapshot } from "@/features/offline/memo-snapshot";
import { getAuthenticatedMemoContext, getMemoOptions } from "@/features/memos/server";

export default async function NewMemoPage() {
  const { user } = await getAuthenticatedMemoContext();
  const options = await getMemoOptions(user.id);
  return (
    <div className="page-stack">
      <MemoOptionsSnapshot ownerId={user.id} options={options} />
      <div className="page-heading"><div><div className="eyebrow">BIBLIOTHÈQUE</div><h1>Nouveau mémo</h1><p>Enregistrez une connaissance dans votre espace privé.</p></div></div>
      <section className="panel memo-form-panel">
        <MemoForm action={createMemoAction} ownerId={user.id} options={options} submitLabel="Créer le mémo" />
      </section>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";

import { DataSettings, type PersonalDataStats } from "@/features/settings/data-settings";
import { OfflineStorageSettings } from "@/features/offline/offline-storage-settings";
import { SyncSettings } from "@/features/offline/sync-settings";
import { PreferencesSettings } from "@/features/settings/preferences-settings";
import { ProfileSettings, type ProfileSettingsData } from "@/features/settings/profile-settings";
import { SecuritySettings } from "@/features/settings/security-settings";
import { createClient } from "@/lib/supabase/server";
import { isRetryableSupabaseAuthError } from "@/lib/supabase/auth-errors";

type SettingsPageProps = {
  searchParams: Promise<{ emailChanged?: string; requestedEmail?: string }>;
};

function safeHttpsUrl(value: string | null) {
  if (!value) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const supabase = await createClient();
  const [{ data: userData, error: userError }, params] = await Promise.all([
    supabase.auth.getUser(),
    searchParams,
  ]);
  if (isRetryableSupabaseAuthError(userError)) {
    throw new Error("La session MemoKit est temporairement inaccessible. Vos données locales restent disponibles hors ligne.");
  }
  if (userError || !userData.user) redirect("/connexion");

  const user = userData.user;
  const [
    profileResult,
    avatarPathResult,
    memoCount,
    collectionCount,
    categoryCount,
    technologyCount,
    resourceCount,
    attachmentCount,
    exportCategories,
    exportTechnologies,
    exportSelectedTechnologies,
    exportCollections,
    exportMemos,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, username, bio, avatar_url, created_at, public_profile_enabled, public_join_date, public_technologies")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("avatar_path")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.from("memos").select("id", { count: "exact", head: true }).eq("owner_id", user.id).is("deleted_at", null),
    supabase.from("collections").select("id", { count: "exact", head: true }).eq("owner_id", user.id).is("deleted_at", null),
    supabase.from("categories").select("id", { count: "exact", head: true }).eq("owner_id", user.id).is("deleted_at", null),
    supabase.from("technologies").select("id", { count: "exact", head: true }).eq("owner_id", user.id).is("deleted_at", null),
    supabase.from("user_resource_library").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("deleted_at", null),
    supabase.from("memo_attachments").select("id", { count: "exact", head: true }).eq("owner_id", user.id),
    supabase
      .from("categories")
      .select("id, name")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("name")
      .limit(500),
    supabase
      .from("technologies")
      .select("id, name, owner_id")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("name")
      .limit(500),
    supabase
      .from("user_technologies")
      .select("technology_id")
      .eq("owner_id", user.id)
      .limit(500),
    supabase
      .from("collections")
      .select("id, name")
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .order("name")
      .limit(500),
    supabase
      .from("memos")
      .select("id, title")
      .eq("owner_id", user.id)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(100),
  ]);

  let avatarUrl = safeHttpsUrl(profileResult.data?.avatar_url ?? null);
  let avatarError: string | null = null;
  if (avatarPathResult.error) {
    avatarError = "Le stockage privé des avatars nécessite l’application de la migration Phase 10.";
  } else if (avatarPathResult.data?.avatar_path) {
    const { data, error } = await supabase.storage
      .from("memokit-profile-avatars")
      .createSignedUrl(avatarPathResult.data.avatar_path, 3600);
    if (error) {
      avatarError = "La photo ne peut pas être chargée. Vérifiez que la migration de stockage est appliquée.";
    } else {
      avatarUrl = data.signedUrl;
    }
  }

  const profile: ProfileSettingsData | null = profileResult.data
    ? {
        displayName: profileResult.data.display_name,
        username: profileResult.data.username ?? "",
        bio: profileResult.data.bio ?? "",
        email: user.email ?? "",
        createdAt: new Intl.DateTimeFormat("fr-FR", {
          dateStyle: "long",
          timeZone: "UTC",
        }).format(new Date(profileResult.data.created_at)),
        avatarUrl,
        avatarError,
        publicProfileEnabled: profileResult.data.public_profile_enabled,
        publicJoinDate: profileResult.data.public_join_date,
        publicTechnologies: profileResult.data.public_technologies,
      }
    : null;

  const count = (result: { count: number | null; error: { message: string } | null }) =>
    result.error ? null : result.count;
  const stats: PersonalDataStats = {
    memos: count(memoCount),
    collections: count(collectionCount),
    categories: count(categoryCount),
    technologies: count(technologyCount),
    resources: count(resourceCount),
    attachments: count(attachmentCount),
  };
  const emailChangeConfirmed = params.emailChanged === "1" &&
    params.requestedEmail?.toLowerCase() === user.email?.toLowerCase();
  const emailChangePendingStep = params.emailChanged === "1" && !emailChangeConfirmed;

  return (
    <div className="page-stack settings-page">
      <header className="page-heading settings-page-heading">
        <div>
          <div className="eyebrow">VOTRE ESPACE</div>
          <h1>Paramètres</h1>
          <p>Profil, préférences de travail, sécurité et données personnelles.</p>
        </div>
      </header>

      <nav className="settings-nav" aria-label="Sections des paramètres">
        <Link href="#profil">Mon profil</Link>
        <Link href="#apparence">Apparence</Link>
        <Link href="#editeur">Éditeur</Link>
        <Link href="#securite">Sécurité</Link>
        <Link href="#hors-ligne">Hors ligne</Link>
        <Link href="#synchronisation">Synchronisation</Link>
        <Link href="#donnees">Mes données</Link>
      </nav>

      {profileResult.error && (
        <p className="settings-status settings-error" role="alert">
          Impossible de charger votre profil. Réessayez plus tard.
        </p>
      )}
      {!profileResult.error && !profile && (
        <p className="settings-status settings-error" role="alert">
          Votre profil n’a pas été trouvé. Reconnectez-vous ou contactez l’assistance.
        </p>
      )}
      {profile && <ProfileSettings profile={profile} />}
      <PreferencesSettings />
      <SecuritySettings
        email={user.email ?? ""}
        emailChangeConfirmed={emailChangeConfirmed}
        emailChangePendingStep={emailChangePendingStep}
      />
      <OfflineStorageSettings ownerId={user.id} />
      <SyncSettings ownerId={user.id} />
      <DataSettings
        stats={stats}
        categories={exportCategories.error ? [] : exportCategories.data}
        technologies={exportTechnologies.error || exportSelectedTechnologies.error
          ? []
          : exportTechnologies.data
              .filter((technology) =>
                technology.owner_id === user.id ||
                exportSelectedTechnologies.data.some((selection) => selection.technology_id === technology.id),
              )
              .map(({ id, name }) => ({ id, name }))}
        collections={exportCollections.error ? [] : exportCollections.data}
        memos={exportMemos.error ? [] : exportMemos.data.map(({ id, title }) => ({ id, name: title }))}
        memoSelectionLimited={(memoCount.count ?? 0) > 100}
      />

      <p className="settings-version">MemoKit · Personal Developer Knowledge Manager <span>•</span> Version 0.1</p>
    </div>
  );
}

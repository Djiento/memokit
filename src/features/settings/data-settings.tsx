"use client";

import { Database, Download, FileArchive, FileText, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type PersonalDataStats = {
  memos: number | null;
  collections: number | null;
  categories: number | null;
  technologies: number | null;
  resources: number | null;
  attachments: number | null;
};

export type DataTransferOption = {
  id: string;
  name: string;
};

type ImportPreview = {
  counts: {
    memos: number;
    categories: number;
    technologies: number;
    collections: number;
    tags: number;
    resources: number;
    attachments: number;
    invalid: number;
    duplicates: number;
    possibleConflicts: number;
  };
  issues: Array<{ item: string; index?: number; field: string; message: string }>;
  matches: Array<{
    sourceId: string;
    title: string;
    match: "same-id" | "exact" | "possible" | "new";
    existingTitle: string | null;
  }>;
  warnings: string[];
  canImport: boolean;
};

type DataSettingsProps = {
  stats: PersonalDataStats;
  categories: DataTransferOption[];
  technologies: DataTransferOption[];
  collections: DataTransferOption[];
  memos: DataTransferOption[];
  memoSelectionLimited: boolean;
};

const statLabels: Array<{ key: keyof PersonalDataStats; label: string }> = [
  { key: "memos", label: "Mémos actifs" },
  { key: "collections", label: "Collections actives" },
  { key: "categories", label: "Catégories personnelles" },
  { key: "technologies", label: "Technologies personnelles" },
  { key: "resources", label: "Ressources dans votre bibliothèque" },
  { key: "attachments", label: "Pièces jointes" },
];

const memoTypes = [
  ["COMMAND", "Commande"],
  ["CODE", "Code"],
  ["CONFIGURATION", "Configuration"],
  ["PROCEDURE", "Procédure"],
  ["NOTE", "Note"],
  ["SQL", "SQL"],
  ["SHORTCUT", "Raccourci"],
] as const;

const matchLabels: Record<ImportPreview["matches"][number]["match"], string> = {
  "same-id": "Identifiant déjà présent",
  exact: "Contenu identique",
  possible: "Titre et type proches",
  new: "Nouveau",
};

async function responseData(response: Response) {
  const data = await response.json().catch(() => null) as {
    message?: string;
    counts?: ImportPreview["counts"];
    issues?: ImportPreview["issues"];
    matches?: ImportPreview["matches"];
    warnings?: string[];
    canImport?: boolean;
    ok?: boolean;
    report?: {
      memosInserted: number;
      memosSkipped: number;
      resourcesInserted: number;
      resourcesSkipped: number;
      attachmentsInserted: number;
      preferencesRestored: boolean;
    } | null;
    reportUnavailable?: boolean;
    cleanupWarning?: string | null;
  } | null;
  if (!response.ok) throw new Error(data?.message ?? "L’opération a échoué.");
  if (!data) throw new Error("La réponse du serveur est invalide.");
  return data;
}

export function DataSettings({
  stats,
  categories,
  technologies,
  collections,
  memos,
  memoSelectionLimited,
}: DataSettingsProps) {
  const router = useRouter();
  const hasUnavailableStat = Object.values(stats).some((value) => value === null);
  const [scope, setScope] = useState("all");
  const [selectedMemoIds, setSelectedMemoIds] = useState<string[]>([]);
  const [memoSearch, setMemoSearch] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [defaultTechnologyId, setDefaultTechnologyId] = useState("");
  const [restorePreferences, setRestorePreferences] = useState(false);
  const [allowPublicMemos, setAllowPublicMemos] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [message, setMessage] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  const filteredMemos = memos.filter((memo) =>
    memo.name.toLocaleLowerCase("fr").includes(memoSearch.toLocaleLowerCase("fr")),
  );
  const hasPublicMemos = preview?.warnings.some((warning) =>
    warning.toLocaleLowerCase("fr").includes("mémos importés sont publics"),
  ) ?? false;

  function toggleMemo(id: string) {
    setSelectedMemoIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length < 100
          ? [...current, id]
          : current,
    );
  }

  async function analyzeFiles() {
    if (!files.length) {
      setMessage("Sélectionnez un fichier à analyser.");
      return;
    }
    setMessage("");
    setPreview(null);
    setAllowPublicMemos(false);
    setIsAnalyzing(true);
    try {
      const body = new FormData();
      for (const file of files) body.append("files", file);
      if (defaultTechnologyId) body.set("defaultTechnologyId", defaultTechnologyId);
      const response = await fetch("/api/data/import/preview", { method: "POST", body });
      const result = await responseData(response);
      setPreview({
        counts: result.counts!,
        issues: result.issues ?? [],
        matches: result.matches ?? [],
        warnings: result.warnings ?? [],
        canImport: result.canImport === true,
      });
      setMessage("Analyse terminée. Aucune donnée n’a été modifiée.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "L’analyse a échoué.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function restoreFiles() {
    if (!files.length || !preview?.canImport) return;
    if (hasPublicMemos && !allowPublicMemos) {
      setMessage("Confirmez que les mémos publics peuvent rester visibles publiquement.");
      return;
    }
    setMessage("");
    setIsRestoring(true);
    try {
      const body = new FormData();
      for (const file of files) body.append("files", file);
      if (defaultTechnologyId) body.set("defaultTechnologyId", defaultTechnologyId);
      body.set("restorePreferences", String(restorePreferences));
      body.set("allowPublicMemos", String(allowPublicMemos));
      const result = await responseData(await fetch("/api/data/import/commit", {
        method: "POST",
        body,
      }));
      if (!result.ok) throw new Error(result.message ?? "La restauration n’a pas abouti.");
      const report = result.report;
      const summary = report
        ? `Restauration terminée : ${report.memosInserted} mémo(s) ajouté(s), ${report.memosSkipped} conservé(s), ${report.attachmentsInserted} pièce(s) jointe(s) restaurée(s), ${report.resourcesSkipped} ressource(s) ignorée(s).`
        : "La restauration est terminée, mais le rapport détaillé est indisponible.";
      setMessage([summary, result.cleanupWarning].filter(Boolean).join(" "));
      setFiles([]);
      setPreview(null);
      setAllowPublicMemos(false);
      setRestorePreferences(false);
      setFileInputKey((current) => current + 1);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "La restauration a échoué.");
    } finally {
      setIsRestoring(false);
    }
  }

  return (
    <section className="settings-section panel" id="donnees" aria-labelledby="data-heading">
      <div className="settings-section-heading">
        <span className="settings-icon"><Database size={19} /></span>
        <div>
          <h2 id="data-heading">Mes données</h2>
          <p>Consultez, exportez et restaurez les données associées à votre compte.</p>
        </div>
      </div>
      <dl className="settings-stats-grid">
        {statLabels.map(({ key, label }) => (
          <div className="settings-stat" key={key}>
            <dt>{label}</dt>
            <dd>{stats[key] ?? "Indisponible"}</dd>
          </div>
        ))}
      </dl>
      {hasUnavailableStat && (
        <p className="settings-status settings-warning" role="status">
          Une ou plusieurs statistiques n’ont pas pu être lues; aucun chiffre estimé n’est affiché.
        </p>
      )}

      <div className="settings-subsection">
        <div className="settings-subsection-title"><Download size={17} /><h3>Exporter mes données</h3></div>
        <p className="settings-note">
          Les fichiers sont générés à la demande depuis votre session. Un export JSON/Markdown est limité à 4 Mio;
          un ZIP complet inclut les pièces jointes disponibles et est refusé si ses limites sont dépassées.
        </p>
        <form className="settings-form" action="/api/data/export" method="get">
          <div className="settings-field">
            <label htmlFor="data-export-format">Format</label>
            <select id="data-export-format" name="format" defaultValue="zip">
              <option value="zip">Sauvegarde complète ZIP</option>
              <option value="json">JSON versionné</option>
              <option value="markdown">Markdown (archive avec index)</option>
            </select>
          </div>
          <div className="settings-field">
            <label htmlFor="data-export-scope">Éléments à exporter</label>
            <select id="data-export-scope" value={scope} onChange={(event) => setScope(event.target.value)}>
              <option value="all">Toutes mes données</option>
              <option value="selected">Mémos sélectionnés</option>
              <option value="category">Par catégorie</option>
              <option value="technology">Par technologie</option>
              <option value="collection">Par collection</option>
              <option value="type">Par type de mémo</option>
              <option value="favorites">Favoris uniquement</option>
            </select>
          </div>
          {scope === "category" && (
            <div className="settings-field settings-field-wide">
              <label htmlFor="data-export-category">Catégorie</label>
              <select id="data-export-category" name="categoryId" required defaultValue="">
                <option value="" disabled>Choisir une catégorie</option>
                {categories.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </div>
          )}
          {scope === "technology" && (
            <div className="settings-field settings-field-wide">
              <label htmlFor="data-export-technology">Technologie</label>
              <select id="data-export-technology" name="technologyId" required defaultValue="">
                <option value="" disabled>Choisir une technologie</option>
                {technologies.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </div>
          )}
          {scope === "collection" && (
            <div className="settings-field settings-field-wide">
              <label htmlFor="data-export-collection">Collection</label>
              <select id="data-export-collection" name="collectionId" required defaultValue="">
                <option value="" disabled>Choisir une collection</option>
                {collections.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </div>
          )}
          {scope === "type" && (
            <div className="settings-field settings-field-wide">
              <label htmlFor="data-export-type">Type de mémo</label>
              <select id="data-export-type" name="memoType" required defaultValue="">
                <option value="" disabled>Choisir un type</option>
                {memoTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          )}
          {scope === "favorites" && <input type="hidden" name="favoritesOnly" value="true" />}
          {scope === "selected" && (
            <div className="settings-field settings-field-wide">
              <label htmlFor="data-memo-search">Rechercher dans les mémos proposés</label>
              <input
                id="data-memo-search"
                value={memoSearch}
                onChange={(event) => setMemoSearch(event.target.value)}
                placeholder="Titre du mémo"
              />
              <div className="data-memo-picker" role="group" aria-label="Sélection des mémos à exporter">
                {filteredMemos.map((memo) => (
                  <label key={memo.id} className="settings-checkbox">
                    <input
                      type="checkbox"
                      checked={selectedMemoIds.includes(memo.id)}
                      onChange={() => toggleMemo(memo.id)}
                    />
                    <span>{memo.name}</span>
                  </label>
                ))}
                {!filteredMemos.length && <span className="settings-note">Aucun mémo trouvé.</span>}
              </div>
              {selectedMemoIds.map((id) => <input key={id} type="hidden" name="memoId" value={id} />)}
              <small>
                Sélectionnés : {selectedMemoIds.length}/100.
                {memoSelectionLimited ? " La liste affiche les 100 mémos actifs les plus récents; utilisez les filtres pour les autres." : ""}
              </small>
            </div>
          )}
          <div className="settings-form-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                setPreview(null);
                setFiles([]);
                setAllowPublicMemos(false);
                setRestorePreferences(false);
                setFileInputKey((current) => current + 1);
                setMessage("Prévisualisation annulée. Aucune donnée n’a été modifiée.");
              }}
              disabled={isRestoring}
            >
              Annuler
            </button>
            <button
              className="button button-primary"
              type="submit"
              disabled={scope === "selected" && selectedMemoIds.length === 0}
            >
              <FileArchive size={16} /> Télécharger l’export
            </button>
          </div>
        </form>
      </div>

      <div className="settings-subsection">
        <div className="settings-subsection-title"><Upload size={17} /><h3>Importer ou restaurer</h3></div>
        <p className="settings-note">
          Formats acceptés : sauvegarde MemoKit JSON version 1, Markdown et ZIP MemoKit/Markdown.
          Chaque fichier d’envoi est limité à 4 Mio. L’analyse ci-dessous ne modifie ni la base ni le stockage.
        </p>
        <div className="settings-form">
          <div className="settings-field settings-field-wide">
            <label htmlFor={`data-import-files-${fileInputKey}`}>Fichiers à analyser</label>
            <input
              key={fileInputKey}
              id={`data-import-files-${fileInputKey}`}
              type="file"
              accept=".json,.md,.markdown,.zip,application/json,text/markdown,application/zip"
              multiple
              onChange={(event) => {
                setFiles(Array.from(event.target.files ?? []));
                setPreview(null);
                setMessage("");
                setAllowPublicMemos(false);
                setRestorePreferences(false);
              }}
            />
            <small>Jusqu’à 20 fichiers Markdown. Les archives ZIP sont contrôlées avant décompression.</small>
          </div>
          <div className="settings-field">
            <label htmlFor="data-import-technology">Technologie par défaut</label>
            <select
              id="data-import-technology"
              value={defaultTechnologyId}
              onChange={(event) => {
                setDefaultTechnologyId(event.target.value);
                setPreview(null);
                setAllowPublicMemos(false);
              }}
            >
              <option value="">Aucune — demander si nécessaire</option>
              {technologies.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
            <small>Utilisée pour les fichiers Markdown sans technologie référençable et les technologies officielles indisponibles.</small>
          </div>
          <div className="settings-form-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={analyzeFiles}
              disabled={isAnalyzing || isRestoring || !files.length}
            >
              <FileText size={16} /> {isAnalyzing ? "Analyse en cours…" : "Analyser et prévisualiser"}
            </button>
          </div>
        </div>

        {preview && (
          <div className="data-import-preview" aria-live="polite">
            <h4>Prévisualisation — aucune donnée n’a encore été modifiée</h4>
            <dl className="settings-stats-grid">
              {Object.entries({
                Mémos: preview.counts.memos,
                Catégories: preview.counts.categories,
                Technologies: preview.counts.technologies,
                Collections: preview.counts.collections,
                Tags: preview.counts.tags,
                Ressources: preview.counts.resources,
                "Pièces jointes": preview.counts.attachments,
                "Éléments invalides": preview.counts.invalid,
                Doublons: preview.counts.duplicates,
                "Conflits possibles": preview.counts.possibleConflicts,
              }).map(([label, count]) => (
                <div className="settings-stat" key={label}><dt>{label}</dt><dd>{count}</dd></div>
              ))}
            </dl>
            {preview.matches.length > 0 && (
              <div className="data-import-list">
                <h5>Mémos détectés</h5>
                {preview.matches.slice(0, 30).map((match) => (
                  <p key={match.sourceId}>
                    <strong>{match.title}</strong>
                    <span>{matchLabels[match.match]}{match.existingTitle ? ` — ${match.existingTitle}` : ""}</span>
                  </p>
                ))}
                {preview.matches.length > 30 && <p>Affichage limité aux 30 premiers éléments.</p>}
              </div>
            )}
            {preview.issues.length > 0 && (
              <div className="data-import-list">
                <h5>Éléments à vérifier</h5>
                {preview.issues.map((item, index) => (
                  <p key={`${item.item}-${item.index ?? ""}-${item.field}-${index}`}>
                    <strong>{item.item}{item.index === undefined ? "" : ` #${item.index + 1}`} · {item.field}</strong>
                    <span>{item.message}</span>
                  </p>
                ))}
              </div>
            )}
            {preview.warnings.map((warning) => (
              <p className="settings-status settings-warning" key={warning} role="status">{warning}</p>
            ))}

            {hasPublicMemos && (
              <label className="settings-checkbox data-import-confirm">
                <input
                  type="checkbox"
                  checked={allowPublicMemos}
                  onChange={(event) => setAllowPublicMemos(event.target.checked)}
                />
                <span>Je confirme l’importation des mémos publics et leur visibilité potentielle.</span>
              </label>
            )}
            {preview.counts.invalid > 0 && (
              <p className="settings-status settings-warning">
                Les éléments invalides ne seront pas importés; les autres seront revalidés côté serveur.
              </p>
            )}
            <p className="settings-note">
              Les identifiants déjà présents et les mémos au contenu exactement identique sont ignorés.
              Les correspondances de titre seules ne sont pas traitées comme des doublons. Aucune donnée existante
              ne sera mise à jour; les préférences ne seront remplacées que si vous le demandez.
            </p>
            <label className="settings-checkbox data-import-confirm">
              <input
                type="checkbox"
                checked={restorePreferences}
                onChange={(event) => setRestorePreferences(event.target.checked)}
              />
              <span>Restaurer aussi les préférences sauvegardées (remplace mes préférences actuelles).</span>
            </label>
            <div className="settings-form-actions">
              <button
                className="button button-primary"
                type="button"
                onClick={restoreFiles}
                disabled={!preview.canImport || isRestoring || isAnalyzing}
              >
                {isRestoring ? "Restauration en cours…" : "Confirmer la restauration"}
              </button>
            </div>
          </div>
        )}
        {message && (
          <p className={`settings-status ${message.includes("échec") || message.includes("impossible") || message.includes("invalide") ? "settings-error" : ""}`} role="status">
            {message}
          </p>
        )}
      </div>

      <div className="settings-subsection">
        <div className="settings-subsection-title"><Trash2 size={17} /><h3>Conservation et suppression</h3></div>
        <p className="settings-note">MemoKit ne propose pas de purge automatique. La suppression du compte nécessite une procédure complète de confirmation et de traitement des données; aucune suppression irréversible n’est activée depuis cette page.</p>
      </div>
    </section>
  );
}

(() => {
  const content = document.getElementById("offline-content");
  const connection = document.getElementById("connection-state");
  const clearButton = document.getElementById("clear-local-data");
  const syncStatus = document.getElementById("offline-sync-status");
  const labels = {
    COMMAND: "Commande",
    CODE: "Code",
    CONFIGURATION: "Configuration",
    PROCEDURE: "Procédure",
    NOTE: "Note",
    SQL: "SQL",
    SHORTCUT: "Raccourci",
  };
  let connectionCheck = 0;
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
  const titleCase = (value) => String(value || "").replaceAll("_", " ").toLocaleLowerCase("fr");

  function setConnection() {
    const checkId = ++connectionCheck;
    if (!navigator.onLine) {
      connection.textContent = "Hors connexion";
      return;
    }
    fetch("/sw.js", { method: "HEAD", cache: "no-store" })
      .then((response) => {
        if (checkId === connectionCheck) connection.textContent = response.ok ? "Connexion disponible" : "Hors connexion";
      })
      .catch(() => {
        if (checkId === connectionCheck) connection.textContent = "Hors connexion";
      });
  }

  function resumeOnline() {
    setConnection();
    const currentUrl = new URL(location.href);
    const requestedPath = currentUrl.searchParams.get("path");
    const target = requestedPath && requestedPath.startsWith("/") && !requestedPath.startsWith("//")
      ? new URL(requestedPath, location.origin)
      : currentUrl.pathname === "/pwa/offline.html"
        ? new URL("/dashboard", location.origin)
        : new URL(`${location.pathname}${location.search}`, location.origin);
    fetch(target.href, { method: "HEAD", cache: "no-store" })
      .then((response) => {
        if (response.ok) location.assign(target.href);
      })
      .catch(() => setConnection());
  }

  function message(text, isError = false) {
    content.innerHTML = `<section class="${isError ? "offline-error" : "empty-state"}">${escapeHtml(text)}</section>`;
  }

  function optionsByKind(options, kind) {
    return options.filter((option) => option.kind === kind);
  }

  function memoSyncLabel(memo) {
    if (memo.localStatus === "CONFLICT") return "Conflit à résoudre lorsque la connexion revient.";
    if (memo.localStatus === "FAILED") return "Échec de synchronisation. Votre version locale est conservée.";
    if (memo.localStatus === "PENDING") return "Enregistré sur cet appareil, en attente de synchronisation.";
    if (Number.isInteger(memo.serverRevision)) return `Synchronisé avec votre compte · révision ${memo.serverRevision}.`;
    return "Copie locale disponible · synchronisation non confirmée.";
  }

  async function refreshSyncStatus(store, ownerId) {
    const queue = await store.getQueue(ownerId);
    const pending = queue.filter((operation) => ["PENDING", "PROCESSING"].includes(operation.status)).length;
    const failed = queue.filter((operation) => operation.status === "FAILED").length;
    const conflicts = queue.filter((operation) => operation.status === "CONFLICT").length;
    const messages = [];
    if (pending) messages.push(`${pending} modification(s) en attente d’envoi.`);
    if (failed) messages.push(`${failed} opération(s) en échec; votre copie locale est conservée.`);
    if (conflicts) messages.push(`${conflicts} conflit(s) à résoudre lorsque la connexion revient.`);
    syncStatus.textContent = messages.join(" ") || "Aucune opération en attente de synchronisation.";
  }

  function buildMemoUrl(memo) {
    return `/memos/${encodeURIComponent(memo.id)}`;
  }

  async function renderList(store, ownerId, memos, options, pathname, params) {
    const recent = pathname === "/recents";
    const favorites = pathname === "/favoris";
    const filtered = store.filterMemos(memos, {
      query: params.get("q") || "",
      type: params.get("type") || "",
      category: params.get("category") || "",
      technology: params.get("technology") || "",
      collection: params.get("collection") || "",
      tags: params.getAll("tag"),
      favorite: favorites || params.get("favorite") === "true",
      recent,
    });
    const categories = optionsByKind(options, "categories");
    const technologies = optionsByKind(options, "technologies");
    const collections = optionsByKind(options, "collections");
    const tags = [...new Map([
      ...optionsByKind(options, "tags"),
      ...memos.flatMap((memo) => memo.tags || []),
    ].map((tag) => [tag.id, tag])).values()];
    const currentType = params.get("type") || "";
    const selectOptions = (items, selected, emptyLabel) => [
      `<option value="">${escapeHtml(emptyLabel)}</option>`,
      ...items.map((item) => `<option value="${escapeHtml(item.id)}"${item.id === selected ? " selected" : ""}>${escapeHtml(item.name)}</option>`),
    ].join("");
    const cards = filtered.map((memo) => `
      <article class="offline-memo-card">
        <span class="offline-card-meta">${escapeHtml(labels[memo.memo_type] || memo.memo_type)} · ${escapeHtml(memo.category?.name || "Sans catégorie")} · ${escapeHtml(memo.technology?.name || "Technologie")}</span>
        <h2><a href="${buildMemoUrl(memo)}">${escapeHtml(memo.title)}</a></h2>
        <p class="offline-save-state" role="status">${escapeHtml(memoSyncLabel(memo))}</p>
        ${memo.description ? `<p>${escapeHtml(memo.description)}</p>` : ""}
        ${memo.tags?.length ? `<div class="offline-card-meta">${memo.tags.map((tag) => `<span class="offline-tag">${escapeHtml(tag.name)}</span>`).join("")}</div>` : ""}
        <div class="offline-card-actions">
          <a class="button button-primary" href="${buildMemoUrl(memo)}">Consulter</a>
          <button class="button" type="button" data-favorite="${escapeHtml(memo.id)}">${memo.isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}</button>
        </div>
      </article>`).join("");
    const title = recent ? "Mémos récents" : favorites ? "Favoris" : "Mémos disponibles hors ligne";
    content.innerHTML = `
      <div class="offline-heading">
        <div><h1>${title}</h1><p>${filtered.length} mémo(s) chargé(s) localement · les autres données ne sont pas téléchargées automatiquement.</p></div>
        <a class="button button-primary" href="/memos/nouveau">Nouveau mémo</a>
      </div>
      <form class="offline-card offline-filters" method="get">
        <label>Rechercher<input name="q" type="search" value="${escapeHtml(params.get("q") || "")}" placeholder="Titre, contenu, tag…" maxlength="100"></label>
        <label>Type<select name="type">${[
          `<option value="">Tous les types</option>`,
          ...Object.entries(labels).map(([value, label]) => `<option value="${value}"${currentType === value ? " selected" : ""}>${label}</option>`),
        ].join("")}</select></label>
        <label>Catégorie<select name="category">${selectOptions(categories, params.get("category"), "Toutes les catégories")}</select></label>
        <label>Technologie<select name="technology">${selectOptions(technologies, params.get("technology"), "Toutes les technologies")}</select></label>
        <label>Collection<select name="collection">${selectOptions(collections, params.get("collection"), "Toutes les collections")}</select></label>
        <label>Tag<select name="tag">${selectOptions(tags, params.get("tag"), "Tous les tags")}</select></label>
        <div class="offline-wide"><button class="button button-primary" type="submit">Filtrer localement</button></div>
      </form>
      ${cards ? `<div class="offline-results">${cards}</div>` : `<div class="empty-state">${memos.length ? "Aucun mémo local ne correspond à ces filtres." : "Aucun mémo n’a encore été chargé sur cet appareil. Connectez-vous et ouvrez votre bibliothèque de mémos en ligne avant la prochaine coupure réseau."}</div>`}
      <p class="offline-footer">Les recherches et filtres ci-dessus utilisent uniquement les données locales.</p>`;
    content.querySelectorAll("[data-favorite]").forEach((button) => {
      button.addEventListener("click", async () => {
        try {
          const memo = memos.find((row) => row.id === button.dataset.favorite);
          await store.setFavorite(ownerId, memo.id, !memo.isFavorite);
          await render(store, ownerId);
        } catch (error) {
          message(error instanceof Error ? error.message : "Impossible d’enregistrer ce favori localement.", true);
        }
      });
    });
  }

  function optionSelect(items, selected, emptyLabel) {
    return `<option value="">${escapeHtml(emptyLabel)}</option>${items.map((item) =>
      `<option value="${escapeHtml(item.id)}"${item.id === selected ? " selected" : ""}>${escapeHtml(item.name)}</option>`,
    ).join("")}`;
  }

  async function renderMemoForm(store, ownerId, options, editMemo) {
    const categories = optionsByKind(options, "categories");
    const technologies = optionsByKind(options, "technologies");
    const collections = optionsByKind(options, "collections");
    const tags = [...new Map([
      ...optionsByKind(options, "tags"),
      ...(editMemo?.tags || []),
    ].map((tag) => [tag.id, tag])).values()];
    const hasOfflineAssociations = categories.length > 0 && technologies.length > 0;
    const categoryId = editMemo?.category?.id || technologies.find((item) => item.id === editMemo?.technology_id)?.category_id || "";
    const formTitle = editMemo ? "Modifier le mémo hors ligne" : "Nouveau mémo hors ligne";
    const selectedTags = (editMemo?.tags || []).map((tag) => tag.name).join(", ");
    content.innerHTML = `
      <div class="offline-heading"><div><h1>${formTitle}</h1><p>Les changements sont enregistrés localement, sans appel à Supabase.</p>${hasOfflineAssociations ? "" : `<p role="status">Les catégories et technologies nécessaires ne sont pas disponibles sur cet appareil.</p>`}</div><a class="button" href="/memos">Annuler</a></div>
      <form id="offline-memo-form" class="offline-card offline-editor">
        <div id="form-error" class="offline-form-error offline-wide" hidden></div>
        <label class="offline-wide">Titre<input name="title" required maxlength="200" value="${escapeHtml(editMemo?.title || "")}"></label>
        <label class="offline-wide">Description<textarea name="description" rows="3" maxlength="2000">${escapeHtml(editMemo?.description || "")}</textarea></label>
        <label>Type<select name="memoType" required>${Object.entries(labels).map(([value, label]) =>
          `<option value="${value}"${editMemo?.memo_type === value ? " selected" : ""}>${label}</option>`,
        ).join("")}</select></label>
        <label>Langage ou environnement<input name="codeLanguage" maxlength="80" value="${escapeHtml(editMemo?.code_language || "")}"></label>
        <label class="offline-wide">Contenu<textarea name="content" rows="12" required>${escapeHtml(editMemo?.content || "")}</textarea></label>
        <label>Catégorie<select name="categoryId" required>${optionSelect(categories, categoryId, "Choisir une catégorie")}</select></label>
        <label>Technologie<select name="technologyId" required>${optionSelect(technologies, editMemo?.technology_id, "Choisir une technologie")}</select></label>
        <label>Collection<select name="collectionId">${optionSelect(collections, editMemo?.collection_id, "Aucune collection")}</select></label>
        <label>Tags, séparés par des virgules<input name="tags" maxlength="1000" value="${escapeHtml(selectedTags)}"></label>
        <label>Visibilité<select name="visibility">${["PRIVATE", "UNLISTED", "PUBLIC"].map((value) =>
          `<option value="${value}"${(editMemo?.visibility || "PRIVATE") === value ? " selected" : ""}>${value === "PRIVATE" ? "Privé" : value === "PUBLIC" ? "Public" : "Non répertorié"}</option>`,
        ).join("")}</select></label>
        <div class="offline-wide"><button class="button button-primary" type="submit"${hasOfflineAssociations ? "" : " disabled"}>${editMemo ? "Enregistrer localement" : "Créer localement"}</button></div>
      </form>`;
    const form = document.getElementById("offline-memo-form");
    const categorySelect = form.elements.categoryId;
    const technologySelect = form.elements.technologyId;
    const collectionSelect = form.elements.collectionId;
    const updateAssociations = (preserve = true) => {
      const selectedTechnology = preserve ? technologySelect.value : "";
      const selectedCollection = preserve ? collectionSelect.value : "";
      const validTechnologies = technologies.filter((item) => item.category_id === categorySelect.value);
      technologySelect.innerHTML = optionSelect(validTechnologies, selectedTechnology, "Choisir une technologie");
      const validCollections = collections.filter((item) => item.technology_id === technologySelect.value);
      collectionSelect.innerHTML = optionSelect(validCollections, selectedCollection, "Aucune collection");
    };
    categorySelect.addEventListener("change", () => updateAssociations(false));
    technologySelect.addEventListener("change", () => updateAssociations(true));
    updateAssociations(true);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const fields = new FormData(form);
      const errorBox = document.getElementById("form-error");
      const title = String(fields.get("title") || "").trim();
      const description = String(fields.get("description") || "").trim();
      const contentValue = String(fields.get("content") || "");
      const type = String(fields.get("memoType") || "");
      const selectedCategory = categories.find((item) => item.id === fields.get("categoryId"));
      const selectedTechnology = technologies.find((item) => item.id === fields.get("technologyId"));
      const selectedCollection = collections.find((item) => item.id === fields.get("collectionId"));
      const validTypes = Object.keys(labels);
      const validUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
      const codeLanguage = String(fields.get("codeLanguage") || "").trim();
      const tagsInput = String(fields.get("tags") || "");
      let error = "";
      if (!title || title.length > 200) error = "Le titre est obligatoire et limité à 200 caractères.";
      else if (description.length > 2000) error = "La description est limitée à 2 000 caractères.";
      else if (!contentValue) error = "Le contenu est obligatoire.";
      else if (!validTypes.includes(type)) error = "Le type de mémo est invalide.";
      else if (!selectedCategory || !selectedTechnology || !validUuid(selectedCategory.id) || !validUuid(selectedTechnology.id) || selectedTechnology.category_id !== selectedCategory.id) error = "Choisissez une catégorie et une technologie disponibles hors ligne.";
      else if (fields.get("collectionId") && (!selectedCollection || !validUuid(selectedCollection.id) || selectedCollection.technology_id !== selectedTechnology.id)) error = "La collection ne correspond pas à la technologie.";
      else if (codeLanguage.length > 80) error = "Le langage ou environnement est limité à 80 caractères.";
      else if (tagsInput.length > 1000) error = "Les tags sont limités à 1 000 caractères.";

      const tagNames = [...new Set(tagsInput.split(",").map((name) => name.trim()).filter(Boolean))];
      if (!error && tagNames.some((name) => name.length > 50)) error = "Chaque tag doit contenir au maximum 50 caractères.";
      const normalizedTags = tagNames.map((name) => {
        const slug = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        return { name, slug };
      });
      const memoTags = [...new Map(normalizedTags.map((tag) => [tag.slug, tag])).values()].map(({ name, slug }) => {
        const match = tags.find((tag) => tag.slug === slug);
        return { id: match?.id || crypto.randomUUID(), name, slug, color: match?.color || null };
      });
      if (!error && memoTags.some((tag) => !tag.slug)) error = "Chaque tag doit contenir au moins une lettre ou un chiffre.";
      const visibility = String(fields.get("visibility") || "PRIVATE");
      if (!error && !["PRIVATE", "UNLISTED", "PUBLIC"].includes(visibility)) error = "La visibilité du mémo est invalide.";
      if (error) {
        errorBox.textContent = error;
        errorBox.hidden = false;
        return;
      }

      const now = new Date().toISOString();
      const operation = editMemo ? "UPDATE" : "CREATE";
      const memo = {
        ...(editMemo || {}),
        id: editMemo?.id || crypto.randomUUID(),
        client_id: editMemo?.client_id || (editMemo ? null : crypto.randomUUID()),
        owner_id: ownerId,
        title,
        description: description || null,
        memo_type: type,
        content: contentValue,
        code_language: codeLanguage || null,
        technology_id: selectedTechnology.id,
        collection_id: selectedCollection?.id || null,
        visibility,
        published_at: visibility === "PUBLIC" ? now : null,
        created_at: editMemo?.created_at || now,
        updated_at: now,
        deleted_at: null,
        revision: (editMemo?.revision || 0) + 1,
        category: selectedCategory,
        technology: selectedTechnology,
        collection: selectedCollection || null,
        tags: memoTags,
        isFavorite: Boolean(editMemo?.isFavorite),
      };
      try {
        await store.saveMemo(ownerId, memo, operation);
        location.assign(buildMemoUrl(memo));
      } catch (saveError) {
        errorBox.textContent = saveError instanceof Error ? saveError.message : "Échec de l’enregistrement local. Aucun changement n’a été confirmé.";
        errorBox.hidden = false;
      }
    });
  }

  async function renderMemoDetail(store, ownerId, memo) {
    if (!memo || memo.deleted_at) {
      message("Ce mémo n’est pas disponible dans les données hors ligne.", true);
      return;
    }
    await store.recordView(ownerId, memo.id);
    content.innerHTML = `
      <div class="offline-heading"><div><h1>${escapeHtml(memo.title)}</h1><p>${escapeHtml(labels[memo.memo_type] || memo.memo_type)} · ${escapeHtml(memo.category?.name || "Catégorie indisponible")} · ${escapeHtml(memo.technology?.name || "Technologie indisponible")}</p></div><a class="button" href="/memos">Tous les mémos</a></div>
      <article class="offline-card">
        ${memo.description ? `<p>${escapeHtml(memo.description)}</p>` : ""}
        <p class="offline-save-state" role="status">${escapeHtml(memoSyncLabel(memo))}</p>
        <div class="offline-card-meta">${(memo.tags || []).map((tag) => `<span class="offline-tag">${escapeHtml(tag.name)}</span>`).join("")}</div>
        <div class="offline-card-actions">
          <a class="button" href="/memos/${encodeURIComponent(memo.id)}/modifier">Modifier hors ligne</a>
          <button class="button" id="toggle-favorite" type="button">${memo.isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}</button>
          <button class="button button-danger" id="delete-memo" type="button">Mettre à la corbeille</button>
          <button class="button" id="copy-content" type="button">Copier le contenu</button>
        </div>
      </article>
      <article class="offline-card"><h2>Contenu</h2><pre class="offline-detail-content">${escapeHtml(memo.content)}</pre></article>
      <p class="offline-footer">Le contenu Markdown est affiché en texte brut hors ligne. Les pièces jointes distantes ne sont pas téléchargées automatiquement.</p>`;
    document.getElementById("toggle-favorite").addEventListener("click", async () => {
      try {
        await store.setFavorite(ownerId, memo.id, !memo.isFavorite);
        await render(store, ownerId);
      } catch (error) {
        message(error instanceof Error ? error.message : "Impossible d’enregistrer ce favori localement.", true);
      }
    });
    document.getElementById("delete-memo").addEventListener("click", async () => {
      if (!confirm(`Mettre « ${memo.title} » à la corbeille locale ?`)) return;
      try {
        await store.deleteMemo(ownerId, memo.id);
        // The standalone offline shell is not mounted under Next's client router.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        location.href = "/memos";
      } catch (error) {
        message(error instanceof Error ? error.message : "Impossible de supprimer ce mémo localement.", true);
      }
    });
    document.getElementById("copy-content").addEventListener("click", async (event) => {
      try {
        await navigator.clipboard.writeText(memo.content);
        event.currentTarget.textContent = "Contenu copié";
      } catch {
        message("Le navigateur n’a pas autorisé la copie. Sélectionnez le contenu puis copiez-le manuellement.", true);
      }
    });
  }

  async function renderResources(store, ownerId, resources, pathname, params) {
    const query = (params.get("q") || "").toLocaleLowerCase("fr").trim();
    const filtered = resources.filter((resource) => {
      if (resource.deleted_at) return false;
      if (pathname === "/ma-bibliotheque" && !resource.library_entry_id) return false;
      if (pathname === "/plugins" && !["PLUGIN", "EXTENSION"].includes(resource.resource_type)) return false;
      if (query && ![resource.name, resource.description, resource.publisher, resource.package_name].filter(Boolean).join(" ").toLocaleLowerCase("fr").includes(query)) return false;
      return true;
    });
    const detailId = pathname.match(/^\/bibliotheque\/([0-9a-f-]{36})$/i)?.[1];
    if (detailId) {
      const resource = filtered.find((item) => item.id === detailId);
      if (!resource) return message("Cette ressource n’a pas été chargée sur cet appareil.", true);
      content.innerHTML = `
        <div class="offline-heading"><div><h1>${escapeHtml(resource.name)}</h1><p>${escapeHtml(titleCase(resource.resource_type))} · ${escapeHtml(resource.publisher || "Éditeur non renseigné")}</p></div><a class="button" href="/ma-bibliotheque">Ma bibliothèque</a></div>
        <article class="offline-card"><p>${escapeHtml(resource.description || "Aucune description disponible.")}</p><div class="offline-card-meta">${(resource.category_names || []).map((name) => `<span class="offline-tag">${escapeHtml(name)}</span>`).join("")}</div>
          <div class="offline-card-actions">${resource.website_url ? `<a class="button" href="${escapeHtml(resource.website_url)}">Site</a>` : ""}${resource.documentation_url ? `<a class="button" href="${escapeHtml(resource.documentation_url)}">Documentation</a>` : ""}${resource.repository_url ? `<a class="button" href="${escapeHtml(resource.repository_url)}">Dépôt</a>` : ""}</div>
          ${resource.personal_notes ? `<h3>Note personnelle</h3><p>${escapeHtml(resource.personal_notes)}</p>` : ""}</article>`;
      return;
    }
    const title = pathname === "/plugins" ? "Plugins et extensions" : pathname === "/bibliotheque" ? "Ressources chargées" : "Ma bibliothèque";
    const cards = filtered.map((resource) => `
      <article class="offline-memo-card">
        <span class="offline-card-meta">${escapeHtml(titleCase(resource.resource_type))} · ${escapeHtml(resource.owner_id ? "Ressource personnelle" : "Catalogue officiel")}</span>
        <h2><a href="/bibliotheque/${encodeURIComponent(resource.id)}">${escapeHtml(resource.name)}</a></h2>
        ${resource.description ? `<p>${escapeHtml(resource.description)}</p>` : ""}
        ${resource.library_entry_id ? `<div class="offline-card-meta">${escapeHtml(resource.user_status || "")}${resource.is_favorite ? " · Favori" : ""}</div>` : ""}
      </article>`).join("");
    content.innerHTML = `
      <div class="offline-heading"><div><h1>${title}</h1><p>${filtered.length} ressource(s) mémorisée(s) localement.</p></div></div>
      <form class="offline-card offline-filters" method="get"><label>Rechercher une ressource<input name="q" type="search" value="${escapeHtml(query)}"></label><div><button class="button button-primary" type="submit">Rechercher localement</button></div></form>
      ${cards ? `<div class="offline-results">${cards}</div>` : `<div class="empty-state">${resources.length ? "Aucune ressource ne correspond à cette recherche." : "Aucune ressource n’a été chargée auparavant sur cet appareil."}</div>`}
      <p class="offline-footer">Les ressources non consultées auparavant ne sont pas disponibles hors ligne.</p>`;
  }

  async function render(store, ownerId) {
    const [memos, options, resources] = await Promise.all([
      store.getMemos(ownerId),
      store.getOptions(ownerId),
      store.getResources(ownerId),
    ]);
    await refreshSyncStatus(store, ownerId);
    const url = new URL(location.href);
    const path = url.searchParams.get("path") || url.pathname;
    const params = url.searchParams;
    if (path === "/memos/nouveau") return renderMemoForm(store, ownerId, options, null);
    const edit = path.match(/^\/memos\/([0-9a-f-]{36})\/modifier$/i);
    if (edit) {
      const memo = memos.find((item) => item.id === edit[1] && !item.deleted_at);
      if (!memo) return message("Ce mémo n’a pas été chargé sur cet appareil et ne peut pas être modifié hors ligne.", true);
      return renderMemoForm(store, ownerId, options, memo);
    }
    const detail = path.match(/^\/memos\/([0-9a-f-]{36})$/i);
    if (detail) return renderMemoDetail(store, ownerId, memos.find((memo) => memo.id === detail[1]));
    if (path === "/dashboard" || path === "/memos" || path === "/favoris" || path === "/recents") {
      return renderList(store, ownerId, memos, options, path === "/dashboard" ? "/memos" : path, params);
    }
    if (["/bibliotheque", "/ma-bibliotheque", "/plugins"].includes(path) || /^\/bibliotheque\/[0-9a-f-]{36}$/i.test(path)) {
      return renderResources(store, ownerId, resources, path, params);
    }
    message("Cette page n’a pas encore de vue hors ligne. Les mémos précédemment chargés restent disponibles dans votre bibliothèque.", true);
  }

  async function start() {
    setConnection();
    const sessionNotice = document.getElementById("offline-session-notice");
    const sessionState = new URL(location.href).searchParams.get("session");
    if (sessionState === "expired" && sessionNotice) {
      sessionNotice.textContent = "Votre session Supabase doit être renouvelée. Le mémo est conservé localement; reconnectez-vous pour le synchroniser.";
      sessionNotice.hidden = false;
    } else if (sessionState === "unavailable" && sessionNotice) {
      sessionNotice.textContent = "Supabase est temporairement inaccessible. Le mémo est conservé localement et sera synchronisé après reconnexion.";
      sessionNotice.hidden = false;
    }
    const store = window.MemoKitOfflineStore;
    if (!store) return message("Le stockage local ne peut pas être initialisé.", true);
    const ownerId = store.activeAccountId();
    clearButton.hidden = !ownerId;
    if (!ownerId) {
      return message("Aucun compte actif n’est disponible hors ligne. Reconnectez-vous en ligne pour consulter vos données privées.");
    }
    try {
      const preferences = await store.getPreferences(ownerId);
      if (preferences?.theme === "DARK") document.body.classList.add("dark");
      await render(store, ownerId);
    } catch (error) {
      message(error instanceof Error ? error.message : "Les données locales n’ont pas pu être lues.", true);
    }
  }

  clearButton.addEventListener("click", async () => {
    if (!confirm("Effacer les mémos et opérations en attente de cet appareil ? Les données Supabase ne seront pas modifiées.")) return;
    try {
      await window.MemoKitOfflineStore.clearAll();
      clearButton.hidden = true;
      syncStatus.textContent = "Les données locales et les opérations en attente ont été effacées.";
      message("Les données privées locales ont été effacées. Les données Supabase restent intactes.");
    } catch (error) {
      message(error instanceof Error ? error.message : "Impossible d’effacer toutes les données locales.", true);
    }
  });
  window.addEventListener("online", resumeOnline);
  window.addEventListener("offline", setConnection);
  start();
})();

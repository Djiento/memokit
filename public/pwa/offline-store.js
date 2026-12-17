(() => {
  const DATABASE_NAME = "memokit-offline";
  const DATABASE_VERSION = 1;
  const ACTIVE_ACCOUNT_KEY = "memokit-offline-active-account";
  const STORE_NAMES = ["memos", "options", "resources", "attachments", "queue", "preferences"];
  let databasePromise;
  let accountTransition = Promise.resolve();

  function openDatabase() {
    if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB n’est pas disponible dans ce navigateur."));
    if (databasePromise) return databasePromise;

    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("memos")) {
          const store = database.createObjectStore("memos", { keyPath: ["ownerId", "id"] });
          store.createIndex("ownerId", "ownerId");
          store.createIndex("ownerUpdated", ["ownerId", "updated_at"]);
          store.createIndex("ownerFavorite", ["ownerId", "isFavorite"]);
        }
        if (!database.objectStoreNames.contains("options")) {
          const store = database.createObjectStore("options", { keyPath: ["ownerId", "kind", "id"] });
          store.createIndex("ownerKind", ["ownerId", "kind"]);
        }
        if (!database.objectStoreNames.contains("resources")) {
          const store = database.createObjectStore("resources", { keyPath: ["ownerId", "id"] });
          store.createIndex("ownerId", "ownerId");
        }
        if (!database.objectStoreNames.contains("attachments")) {
          const store = database.createObjectStore("attachments", { keyPath: ["ownerId", "id"] });
          store.createIndex("ownerId", "ownerId");
        }
        if (!database.objectStoreNames.contains("queue")) {
          const store = database.createObjectStore("queue", { keyPath: "id" });
          store.createIndex("ownerStatus", ["ownerId", "status"]);
          store.createIndex("ownerCreated", ["ownerId", "createdAt"]);
        }
        if (!database.objectStoreNames.contains("preferences")) {
          database.createObjectStore("preferences", { keyPath: "ownerId" });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
      request.onerror = () => {
        databasePromise = undefined;
        reject(request.error || new Error("Impossible d’ouvrir le stockage local."));
      };
      request.onblocked = () => reject(new Error("Une autre page empêche la mise à jour du stockage local."));
    });
    return databasePromise;
  }

  function validAccountId(ownerId) {
    return typeof ownerId === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId);
  }

  function requireAccountId(ownerId) {
    if (!validAccountId(ownerId)) throw new Error("Compte local invalide.");
  }

  function transact(storeNames, mode, enqueue) {
    return openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction(storeNames, mode);
      let result;
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event("memokit-offline-changed"));
        resolve(result);
      };
      transaction.onerror = () => reject(transaction.error || new Error("Échec du stockage local."));
      transaction.onabort = () => reject(transaction.error || new Error("Écriture locale annulée."));
      try {
        result = enqueue(transaction);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    }));
  }

  function withActiveAccount(ownerId, operation) {
    requireAccountId(ownerId);
    return reconcileAccount(ownerId).then(() => operation());
  }

  function reconcileAccount(ownerId) {
    if (ownerId !== null) requireAccountId(ownerId);
    const transition = accountTransition.then(async () => {
      let activeAccount;
      try {
        activeAccount = localStorage.getItem(ACTIVE_ACCOUNT_KEY);
      } catch {
        throw new Error("Le navigateur ne permet pas de vérifier le compte local actif.");
      }

      if (activeAccount !== ownerId) {
        await clearDatabase();
        try {
          if (ownerId) localStorage.setItem(ACTIVE_ACCOUNT_KEY, ownerId);
          else localStorage.removeItem(ACTIVE_ACCOUNT_KEY);
        } catch {
          throw new Error("Impossible d’enregistrer le compte actif pour le mode hors ligne.");
        }
      }
      return ownerId;
    });
    accountTransition = transition.catch(() => undefined);
    return transition;
  }

  function clearDatabase() {
    return openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAMES, "readwrite");
      for (const name of STORE_NAMES) transaction.objectStore(name).clear();
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event("memokit-offline-changed"));
        resolve();
      };
      transaction.onerror = () => reject(transaction.error || new Error("Impossible d’effacer les données locales."));
      transaction.onabort = () => reject(transaction.error || new Error("Effacement local annulé."));
    }));
  }

  function activeAccountId() {
    try {
      const ownerId = localStorage.getItem(ACTIVE_ACCOUNT_KEY);
      return validAccountId(ownerId) ? ownerId : null;
    } catch {
      throw new Error("Le navigateur ne permet pas de lire le compte local actif.");
    }
  }

  function cacheRows(ownerId, storeName, rows) {
    return withActiveAccount(ownerId, () => transact([storeName], "readwrite", (transaction) => {
      const store = transaction.objectStore(storeName);
      for (const row of rows) {
        if (typeof row.id !== "string") continue;
        store.put({ ...row, ownerId, cachedAt: new Date().toISOString() });
      }
    }));
  }

  function cacheOptions(ownerId, options) {
    const kinds = Object.keys(options);
    return withActiveAccount(ownerId, () => transact(["options"], "readwrite", (transaction) => {
      const store = transaction.objectStore("options");
      for (const kind of kinds) {
        const index = store.index("ownerKind");
        const request = index.openCursor(IDBKeyRange.only([ownerId, kind]));
        request.onsuccess = () => {
          const cursor = request.result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          } else {
            for (const row of options[kind]) {
              if (typeof row.id === "string") store.put({ ...row, ownerId, kind });
            }
          }
        };
      }
    }));
  }

  function readAllForOwner(ownerId, storeName) {
    return withActiveAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, "readonly");
      const request = transaction.objectStore(storeName).index("ownerId").getAll(IDBKeyRange.only(ownerId));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Impossible de lire les données locales."));
      transaction.onabort = () => reject(transaction.error || new Error("Lecture locale annulée."));
    })));
  }

  function cacheMemos(ownerId, memos) {
    return withActiveAccount(ownerId, () => transact(["memos"], "readwrite", (transaction) => {
      const store = transaction.objectStore("memos");
      for (const memo of memos) {
        if (typeof memo.id !== "string") continue;
        const request = store.get([ownerId, memo.id]);
        request.onsuccess = () => {
          const existing = request.result;
          if (existing?.localStatus === "PENDING") return;
          store.put({
            ...existing,
            ...memo,
            ownerId,
            localLastViewedAt: existing?.localLastViewedAt ?? memo.localLastViewedAt,
            cachedAt: new Date().toISOString(),
          });
        };
      }
    }));
  }

  function cacheResources(ownerId, resources) {
    return cacheRows(ownerId, "resources", resources);
  }

  function getMemos(ownerId) {
    return readAllForOwner(ownerId, "memos");
  }

  function getResources(ownerId) {
    return readAllForOwner(ownerId, "resources");
  }

  function getOptions(ownerId, kind) {
    return withActiveAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("options", "readonly");
      const request = transaction.objectStore("options").index("ownerKind").getAll(
        kind ? IDBKeyRange.only([ownerId, kind]) : IDBKeyRange.bound([ownerId, ""], [ownerId, "\uffff"]),
      );
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Impossible de lire les options locales."));
    })));
  }

  function getMemo(ownerId, memoId) {
    return withActiveAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("memos", "readonly");
      const request = transaction.objectStore("memos").get([ownerId, memoId]);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("Impossible de lire ce mémo local."));
    })));
  }

  function enqueue(transaction, ownerId, operation, memoId, payload) {
    const now = new Date().toISOString();
    transaction.objectStore("queue").add({
      id: crypto.randomUUID(),
      ownerId,
      operation,
      entityId: memoId,
      payload,
      createdAt: now,
      updatedAt: now,
      status: "PENDING",
      attempts: 0,
    });
  }

  function saveMemo(ownerId, memo, operation, associationsChanged) {
    requireAccountId(ownerId);
    if (!["CREATE", "UPDATE"].includes(operation) || !memo || typeof memo.id !== "string") {
      return Promise.reject(new Error("Opération de mémo locale invalide."));
    }
    return withActiveAccount(ownerId, () => transact(["memos", "queue"], "readwrite", (transaction) => {
      const row = {
        ...memo,
        ownerId,
        localUpdatedAt: new Date().toISOString(),
        localStatus: "PENDING",
      };
      transaction.objectStore("memos").put(row);
      enqueue(transaction, ownerId, operation, memo.id, row);
      if (operation === "UPDATE" && associationsChanged) {
        enqueue(transaction, ownerId, "ASSOCIATION", memo.id, {
          technology_id: memo.technology_id,
          collection_id: memo.collection_id,
          tags: memo.tags || [],
        });
      }
    }));
  }

  function deleteMemo(ownerId, memoId) {
    return withActiveAccount(ownerId, () => transact(["memos", "queue"], "readwrite", (transaction) => {
      const store = transaction.objectStore("memos");
      const request = store.get([ownerId, memoId]);
      request.onsuccess = () => {
        const memo = request.result;
        if (!memo) {
          transaction.abort();
          return;
        }
        const deletedAt = new Date().toISOString();
        const row = { ...memo, deleted_at: deletedAt, localUpdatedAt: deletedAt, localStatus: "PENDING" };
        store.put(row);
        enqueue(transaction, ownerId, "DELETE", memoId, { deleted_at: deletedAt });
      };
    }));
  }

  function setFavorite(ownerId, memoId, isFavorite) {
    return withActiveAccount(ownerId, () => transact(["memos", "queue"], "readwrite", (transaction) => {
      const store = transaction.objectStore("memos");
      const request = store.get([ownerId, memoId]);
      request.onsuccess = () => {
        const memo = request.result;
        if (!memo) {
          transaction.abort();
          return;
        }
        const row = { ...memo, isFavorite, localUpdatedAt: new Date().toISOString(), localStatus: "PENDING" };
        store.put(row);
        enqueue(transaction, ownerId, "FAVORITE", memoId, { isFavorite });
      };
    }));
  }

  function recordView(ownerId, memoId) {
    return withActiveAccount(ownerId, () => transact(["memos"], "readwrite", (transaction) => {
      const store = transaction.objectStore("memos");
      const request = store.get([ownerId, memoId]);
      request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, localLastViewedAt: new Date().toISOString() });
      };
    }));
  }

  function getQueue(ownerId) {
    return withActiveAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("queue", "readonly");
      const request = transaction.objectStore("queue").index("ownerCreated").getAll(
        IDBKeyRange.bound([ownerId, ""], [ownerId, "\uffff"]),
      );
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Impossible de lire les opérations en attente."));
    })));
  }

  function savePreferences(ownerId, preferences) {
    requireAccountId(ownerId);
    return withActiveAccount(ownerId, () => transact(["preferences"], "readwrite", (transaction) => {
      transaction.objectStore("preferences").put({
        ownerId,
        preferences,
        updatedAt: new Date().toISOString(),
      });
    }));
  }

  function getPreferences(ownerId) {
    return withActiveAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("preferences", "readonly");
      const request = transaction.objectStore("preferences").get(ownerId);
      request.onsuccess = () => resolve(request.result?.preferences ?? null);
      request.onerror = () => reject(request.error || new Error("Impossible de lire les préférences locales."));
    })));
  }

  function getStorageEstimate() {
    if (!navigator.storage || typeof navigator.storage.estimate !== "function") return Promise.resolve(null);
    return navigator.storage.estimate();
  }

  function clearAll() {
    return clearDatabase().then(() => {
      try {
        localStorage.removeItem(ACTIVE_ACCOUNT_KEY);
      } catch {
        throw new Error("Les données locales ont été effacées, mais le compte actif n’a pas pu être réinitialisé.");
      }
    });
  }

  function filterMemos(memos, filters) {
    const query = (filters.query || "").trim().toLocaleLowerCase("fr");
    const selectedTags = new Set(filters.tags || []);
    return memos.filter((memo) => {
      if (memo.deleted_at) return false;
      if (filters.favorite && !memo.isFavorite) return false;
      if (filters.type && memo.memo_type !== filters.type) return false;
      if (filters.category && memo.category?.id !== filters.category) return false;
      if (filters.technology && memo.technology_id !== filters.technology) return false;
      if (filters.collection && memo.collection_id !== filters.collection) return false;
      if (selectedTags.size && ![...(memo.tags || [])].some((tag) => selectedTags.has(tag.id))) return false;
      if (filters.recent && !memo.localLastViewedAt) return false;
      if (query) {
        const searchable = [
          memo.title,
          memo.description,
          memo.content,
          memo.code_language,
          memo.technology?.name,
          memo.category?.name,
          memo.collection?.name,
          ...(memo.tags || []).map((tag) => tag.name),
        ].filter(Boolean).join(" ").toLocaleLowerCase("fr");
        if (!searchable.includes(query)) return false;
      }
      return true;
    }).sort((first, second) => {
      if (filters.recent) return String(second.localLastViewedAt).localeCompare(String(first.localLastViewedAt));
      return String(second.updated_at || second.created_at).localeCompare(String(first.updated_at || first.created_at));
    });
  }

  window.MemoKitOfflineStore = {
    activeAccountId,
    cacheMemos,
    cacheOptions,
    cacheResources,
    clearAll,
    deleteMemo,
    filterMemos,
    getMemo,
    getMemos,
    getOptions,
    getPreferences,
    getQueue,
    getResources,
    getStorageEstimate,
    reconcileAccount,
    recordView,
    saveMemo,
    savePreferences,
    setFavorite,
  };
})();

(() => {
  const DATABASE_NAME = "memokit-offline";
  const DATABASE_VERSION = 2;
  const ACTIVE_ACCOUNT_KEY = "memokit-offline-active-account";
  const DEVICE_ID_KEY = "memokit-offline-device-id";
  const DEVICE_NAME_KEY = "memokit-offline-device-name";
  const STORE_NAMES = ["memos", "options", "resources", "attachments", "queue", "preferences", "conflicts", "syncState"];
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
        const queue = request.transaction.objectStore("queue");
        if (!queue.indexNames.contains("ownerEntity")) queue.createIndex("ownerEntity", ["ownerId", "entityId"]);
        if (!database.objectStoreNames.contains("preferences")) {
          database.createObjectStore("preferences", { keyPath: "ownerId" });
        }
        if (!database.objectStoreNames.contains("conflicts")) {
          const store = database.createObjectStore("conflicts", { keyPath: "id" });
          store.createIndex("ownerCreated", ["ownerId", "createdAt"]);
        }
        if (!database.objectStoreNames.contains("syncState")) {
          database.createObjectStore("syncState", { keyPath: "ownerId" });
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

  function withCurrentAccount(ownerId, operation) {
    requireAccountId(ownerId);
    try {
      if (activeAccountId() !== ownerId) {
        return Promise.reject(new Error("Le compte local a changé pendant la synchronisation."));
      }
    } catch (error) {
      return Promise.reject(error);
    }
    return Promise.resolve().then(operation);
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

  function getDeviceId() {
    let id;
    try {
      id = localStorage.getItem(DEVICE_ID_KEY);
      if (!validAccountId(id)) {
        id = crypto.randomUUID();
        localStorage.setItem(DEVICE_ID_KEY, id);
      }
    } catch {
      throw new Error("Impossible de conserver l’identifiant de cet appareil.");
    }
    return id;
  }

  function getDeviceName() {
    try {
      return localStorage.getItem(DEVICE_NAME_KEY) || "MemoKit sur cet appareil";
    } catch {
      throw new Error("Impossible de lire le nom de cet appareil.");
    }
  }

  function saveDeviceName(name) {
    const normalized = String(name || "").trim();
    if (!normalized || normalized.length > 80) throw new Error("Le nom de l’appareil doit contenir de 1 à 80 caractères.");
    try {
      localStorage.setItem(DEVICE_NAME_KEY, normalized);
    } catch {
      throw new Error("Impossible d’enregistrer le nom de cet appareil.");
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
          if (existing?.localStatus) return;
          store.put({
            ...existing,
            ...memo,
            ownerId,
            serverRevision: typeof memo.revision === "number" ? memo.revision : existing?.serverRevision ?? 0,
            serverFavorite: memo.isFavorite === true,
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

  function memoPayload(memo) {
    return {
      client_id: memo.client_id ?? null,
      title: memo.title,
      description: memo.description ?? null,
      memo_type: memo.memo_type,
      content: memo.content,
      code_language: memo.code_language ?? null,
      technology_id: memo.technology_id,
      collection_id: memo.collection_id ?? null,
      visibility: memo.visibility ?? "PRIVATE",
      published_at: memo.published_at ?? null,
      tags: (Array.isArray(memo.tags) ? memo.tags : []).map((tag) => ({
        name: tag.name,
        slug: tag.slug,
        color: tag.color ?? null,
      })),
      isFavorite: memo.isFavorite === true,
    };
  }

  function serverRevision(memo) {
    if (Number.isInteger(memo.serverRevision)) return memo.serverRevision;
    if (Number.isInteger(memo.baseRevision)) return memo.baseRevision;
    return Number.isInteger(memo.revision) ? memo.revision : 0;
  }

  function nextQueueTimestamp(queued) {
    const latest = queued.reduce((maximum, operation) => {
      const timestamp = Date.parse(operation.createdAt || "");
      return Number.isFinite(timestamp) ? Math.max(maximum, timestamp) : maximum;
    }, 0);
    return new Date(Math.max(Date.now(), latest + 1)).toISOString();
  }

  function newQueueOperation(ownerId, deviceId, operation, memo, payload, baseRevision, createdAt) {
    const now = createdAt || new Date().toISOString();
    return {
      id: crypto.randomUUID(),
      ownerId,
      deviceId,
      operation,
      entityId: memo.id,
      memoId: memo.id,
      payload,
      baseRevision,
      createdAt: now,
      updatedAt: now,
      lastAttemptAt: null,
      status: "PENDING",
      attempts: 0,
      error: null,
    };
  }

  function saveMemo(ownerId, memo, operation) {
    requireAccountId(ownerId);
    if (!["CREATE", "UPDATE"].includes(operation) || !memo || typeof memo.id !== "string") {
      return Promise.reject(new Error("Opération de mémo locale invalide."));
    }
    return withActiveAccount(ownerId, () => transact(["memos", "queue"], "readwrite", (transaction) => {
      const memos = transaction.objectStore("memos");
      const existingRequest = memos.get([ownerId, memo.id]);
      existingRequest.onsuccess = () => {
        const existing = existingRequest.result;
        const row = {
          ...memo,
          ownerId,
          serverRevision: Number.isInteger(existing?.serverRevision)
            ? existing.serverRevision
            : existing?.localStatus ? undefined : existing?.revision ?? (operation === "CREATE" ? 0 : undefined),
          serverFavorite: typeof existing?.serverFavorite === "boolean"
            ? existing.serverFavorite
            : existing ? existing.isFavorite === true : memo.isFavorite === true,
          localUpdatedAt: new Date().toISOString(),
          localStatus: "PENDING",
        };
        memos.put(row);
      const queue = transaction.objectStore("queue");
      const request = queue.index("ownerEntity").getAll(IDBKeyRange.only([ownerId, memo.id]));
      request.onsuccess = () => {
        const queued = request.result.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        const pendingCreate = queued.find((item) =>
          item.operation === "CREATE" && item.status === "PENDING" && (item.attempts || 0) === 0,
        );
        const pendingUpdate = [...queued].reverse().find((item) => item.operation === "UPDATE" && item.status === "PENDING");
        const payload = memoPayload(row);
        const now = new Date().toISOString();

        if (pendingCreate) {
          pendingCreate.payload = payload;
          pendingCreate.updatedAt = now;
          queue.put(pendingCreate);
          for (const item of queued) {
            if (item.operation === "FAVORITE" && item.status === "PENDING") queue.delete(item.id);
          }
          return;
        }
        if (pendingUpdate) {
          pendingUpdate.payload = payload;
          pendingUpdate.updatedAt = now;
          queue.put(pendingUpdate);
          return;
        }
        queue.add(newQueueOperation(
          ownerId,
          getDeviceId(),
          operation,
          row,
          payload,
          operation === "CREATE" ? 0 : serverRevision(row),
          nextQueueTimestamp(queued),
        ));
      };
      };
    })).then((result) => {
      window.dispatchEvent(new Event("memokit-sync-request"));
      return result;
    });
  }

  function deleteMemo(ownerId, memoId) {
    return withActiveAccount(ownerId, () => transact(["memos", "queue"], "readwrite", (transaction) => {
      const store = transaction.objectStore("memos");
      const queue = transaction.objectStore("queue");
      const request = store.get([ownerId, memoId]);
      request.onsuccess = () => {
        const memo = request.result;
        if (!memo) {
          transaction.abort();
          return;
        }
        const queueRequest = queue.index("ownerEntity").getAll(IDBKeyRange.only([ownerId, memoId]));
        queueRequest.onsuccess = () => {
          const queued = queueRequest.result;
          const pendingCreate = queued.find((item) =>
            item.operation === "CREATE" && item.status === "PENDING" && (item.attempts || 0) === 0,
          );
          if (pendingCreate) {
            for (const item of queued) {
              if (item.status === "PENDING") queue.delete(item.id);
            }
            store.delete([ownerId, memoId]);
            return;
          }

        const deletedAt = new Date().toISOString();
        const row = { ...memo, deleted_at: deletedAt, localUpdatedAt: deletedAt, localStatus: "PENDING" };
        store.put(row);
          const pendingUpdate = [...queued].reverse().find((item) => item.operation === "UPDATE" && item.status === "PENDING");
          for (const item of queued) {
            const possiblyAcceptedCreate = item.operation === "CREATE" && (item.attempts || 0) > 0;
            if (item.status === "PENDING" && item !== pendingUpdate && !possiblyAcceptedCreate) {
              queue.delete(item.id);
            }
          }
          if (pendingUpdate) {
            pendingUpdate.operation = "DELETE";
            pendingUpdate.payload = { deleted_at: deletedAt };
            pendingUpdate.updatedAt = deletedAt;
            queue.put(pendingUpdate);
          } else {
            queue.add(newQueueOperation(
              ownerId, getDeviceId(), "DELETE", row, { deleted_at: deletedAt }, serverRevision(row),
              nextQueueTimestamp(queued),
            ));
          }
        };
      };
    })).then((result) => {
      window.dispatchEvent(new Event("memokit-sync-request"));
      return result;
    });
  }

  function setFavorite(ownerId, memoId, isFavorite) {
    return withActiveAccount(ownerId, () => transact(["memos", "queue"], "readwrite", (transaction) => {
      const store = transaction.objectStore("memos");
      const queue = transaction.objectStore("queue");
      const request = store.get([ownerId, memoId]);
      request.onsuccess = () => {
        const memo = request.result;
        if (!memo) {
          transaction.abort();
          return;
        }
        const remoteFavorite = typeof memo.serverFavorite === "boolean" ? memo.serverFavorite : memo.isFavorite === true;
        const row = {
          ...memo,
          isFavorite,
          serverFavorite: remoteFavorite,
          localUpdatedAt: new Date().toISOString(),
          localStatus: "PENDING",
        };
        store.put(row);
        const queueRequest = queue.index("ownerEntity").getAll(IDBKeyRange.only([ownerId, memoId]));
        queueRequest.onsuccess = () => {
          const queued = queueRequest.result;
          const pendingCreate = queued.find((item) =>
            item.operation === "CREATE" && item.status === "PENDING" && (item.attempts || 0) === 0,
          );
          if (pendingCreate) {
            pendingCreate.payload = { ...pendingCreate.payload, isFavorite };
            pendingCreate.updatedAt = row.localUpdatedAt;
            queue.put(pendingCreate);
            return;
          }

          const pendingFavorite = [...queued].reverse().find((item) => item.operation === "FAVORITE" && item.status === "PENDING");
          if (pendingFavorite && isFavorite === remoteFavorite) {
            queue.delete(pendingFavorite.id);
          } else if (pendingFavorite) {
            pendingFavorite.payload = { isFavorite };
            pendingFavorite.updatedAt = row.localUpdatedAt;
            queue.put(pendingFavorite);
          } else if (isFavorite !== remoteFavorite) {
            queue.add(newQueueOperation(
              ownerId, getDeviceId(), "FAVORITE", row, { isFavorite }, serverRevision(row),
              nextQueueTimestamp(queued),
            ));
          }
        };
      };
    })).then((result) => {
      window.dispatchEvent(new Event("memokit-sync-request"));
      return result;
    });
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
    return withCurrentAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("queue", "readonly");
      const request = transaction.objectStore("queue").index("ownerCreated").getAll(
        IDBKeyRange.bound([ownerId, ""], [ownerId, "\uffff"]),
      );
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Impossible de lire les opérations en attente."));
    })));
  }

  function normalizeQueue(ownerId) {
    return withCurrentAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction(["queue", "memos"], "readwrite");
      const queue = transaction.objectStore("queue");
      const memos = transaction.objectStore("memos");
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event("memokit-offline-changed"));
        resolve();
      };
      transaction.onerror = () => reject(transaction.error || new Error("Impossible de préparer les opérations locales."));
      transaction.onabort = () => reject(transaction.error || new Error("Préparation des opérations annulée."));
      const request = queue.index("ownerCreated").getAll(
        IDBKeyRange.bound([ownerId, ""], [ownerId, "\uffff"]),
      );
      request.onsuccess = () => {
        const groups = new Map();
        for (const operation of request.result) {
          if (!groups.has(operation.entityId)) groups.set(operation.entityId, []);
          groups.get(operation.entityId).push(operation);
        }
        for (const [memoId, operations] of groups) {
          const pending = operations
            .filter((item) => item.status === "PENDING")
            .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
          if (!pending.length) continue;
          const memoRequest = memos.get([ownerId, memoId]);
          memoRequest.onsuccess = () => {
            const memo = memoRequest.result;
            if (!memo) {
              for (const item of pending) {
                item.status = "FAILED";
                item.error = "Le mémo local associé à cette opération est introuvable.";
                queue.put(item);
              }
              return;
            }

            const create = pending.find((item) => item.operation === "CREATE");
            const deletion = [...pending].reverse().find((item) => item.operation === "DELETE");
            const updates = pending.filter((item) => item.operation === "UPDATE");
            const favorites = pending.filter((item) => item.operation === "FAVORITE");
            const associations = pending.filter((item) => item.operation === "ASSOCIATION");
            const remoteRevision = Number.isInteger(memo.serverRevision)
              ? memo.serverRevision
              : Math.max(0, (Number.isInteger(memo.revision) ? memo.revision : 0) - updates.length);

            if (create) {
              if ((create.attempts || 0) > 0) return;
              create.operation = "CREATE";
              create.payload = memoPayload(memo);
              create.baseRevision = 0;
              create.deviceId = create.deviceId || getDeviceId();
              queue.put(create);
              for (const item of pending) {
                if (item.id !== create.id && !(deletion && item.id === deletion.id)) queue.delete(item.id);
              }
              return;
            }

            if (deletion) {
              const target = updates[0] || deletion;
              target.operation = "DELETE";
              target.payload = { deleted_at: memo.deleted_at || new Date().toISOString() };
              target.baseRevision = remoteRevision;
              target.deviceId = target.deviceId || getDeviceId();
              queue.put(target);
              for (const item of pending) if (item.id !== target.id) queue.delete(item.id);
              return;
            }

            if (updates.length || associations.length) {
              const target = updates[0] || associations[0];
              target.operation = "UPDATE";
              target.payload = memoPayload(memo);
              target.baseRevision = remoteRevision;
              target.deviceId = target.deviceId || getDeviceId();
              queue.put(target);
              for (const item of pending) {
                if (item.id !== target.id) queue.delete(item.id);
              }
              return;
            }

            if (favorites.length) {
              const target = favorites[0];
              target.operation = "FAVORITE";
              target.payload = { isFavorite: memo.isFavorite === true };
              target.baseRevision = remoteRevision;
              target.deviceId = target.deviceId || getDeviceId();
              queue.put(target);
              for (const item of favorites.slice(1)) queue.delete(item.id);
            }
          };
        }
      };
      request.onerror = () => {
        transaction.abort();
        reject(request.error || new Error("Impossible de lire la file locale."));
      };
    })));
  }

  function recoverInterrupted(ownerId) {
    return withCurrentAccount(ownerId, () => transact(["queue"], "readwrite", (transaction) => {
      const request = transaction.objectStore("queue").index("ownerStatus").getAll(
        IDBKeyRange.only([ownerId, "PROCESSING"]),
      );
      request.onsuccess = () => {
        const now = Date.now();
        for (const operation of request.result) {
          const attemptedAt = Date.parse(operation.lastAttemptAt || "");
          if (!Number.isFinite(attemptedAt) || now - attemptedAt > 60000) {
            operation.status = "PENDING";
            operation.updatedAt = new Date().toISOString();
            transaction.objectStore("queue").put(operation);
          }
        }
      };
    }));
  }

  function claimQueue(ownerId, limit) {
    return withCurrentAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("queue", "readwrite");
      const store = transaction.objectStore("queue");
      let claimed = [];
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event("memokit-offline-changed"));
        resolve(claimed);
      };
      transaction.onerror = () => reject(transaction.error || new Error("Impossible de préparer la file de synchronisation."));
      transaction.onabort = () => reject(transaction.error || new Error("Préparation de la file annulée."));
      const request = store.index("ownerCreated").getAll(
        IDBKeyRange.bound([ownerId, ""], [ownerId, "\uffff"]),
      );
      request.onsuccess = () => {
        const queued = request.result.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        const blocked = new Set(queued
          .filter((item) => item.status !== "PENDING")
          .map((item) => item.entityId));
        const selected = new Set();
        const now = Date.now();
        const maximum = Math.max(1, Math.min(Number(limit) || 20, 25));
        for (const item of queued) {
          if (claimed.length >= maximum) break;
          if (item.status !== "PENDING" || blocked.has(item.entityId) || selected.has(item.entityId)) continue;
          if (item.nextAttemptAt && Date.parse(item.nextAttemptAt) > now) {
            blocked.add(item.entityId);
            continue;
          }
          selected.add(item.entityId);
          if (!item.deviceId) item.deviceId = getDeviceId();
          item.status = "PROCESSING";
          item.attempts = (item.attempts || 0) + 1;
          item.lastAttemptAt = new Date(now).toISOString();
          item.updatedAt = item.lastAttemptAt;
          item.error = null;
          store.put(item);
          claimed.push(item);
        }
      };
      request.onerror = () => {
        transaction.abort();
        reject(request.error || new Error("Impossible de lire la file de synchronisation."));
      };
    })));
  }

  function applySyncResult(ownerId, result) {
    if (!result || typeof result.id !== "string") return Promise.reject(new Error("Réponse de synchronisation invalide."));
    return withCurrentAccount(ownerId, () => transact(["queue", "memos", "conflicts"], "readwrite", (transaction) => {
      const queue = transaction.objectStore("queue");
      const memos = transaction.objectStore("memos");
      const conflicts = transaction.objectStore("conflicts");
      const queueRequest = queue.get(result.id);
      queueRequest.onsuccess = () => {
        const operation = queueRequest.result;
        if (!operation || operation.ownerId !== ownerId) return;
        const memoRequest = memos.get([ownerId, operation.entityId]);
        memoRequest.onsuccess = () => {
          const memo = memoRequest.result;
          if (result.status === "ACCEPTED") {
            queue.delete(operation.id);
            if (!memo) return;
            if (Number.isInteger(result.revision)) {
              memo.serverRevision = result.revision;
              memo.revision = result.revision;
            }
            if (operation.operation === "FAVORITE") memo.serverFavorite = operation.payload.isFavorite === true;
            else if (typeof operation.payload.isFavorite === "boolean") memo.serverFavorite = operation.payload.isFavorite;
            const remainingRequest = queue.index("ownerEntity").getAll(
              IDBKeyRange.only([ownerId, operation.entityId]),
            );
            remainingRequest.onsuccess = () => {
              const remaining = remainingRequest.result.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
              const next = remaining.find((item) => item.status === "PENDING");
              if (next && Number.isInteger(result.revision)) {
                next.baseRevision = result.revision;
                next.updatedAt = new Date().toISOString();
                queue.put(next);
              }
              const hasLocalWork = remaining.some((item) =>
                ["PENDING", "PROCESSING", "CONFLICT", "FAILED"].includes(item.status),
              );
              if (hasLocalWork) memo.localStatus = remaining.some((item) => item.status === "CONFLICT") ? "CONFLICT" : "PENDING";
              else delete memo.localStatus;
              memos.put(memo);
            };
            return;
          }
          if (result.status === "CONFLICT") {
            operation.status = "CONFLICT";
            operation.conflictId = result.conflictId;
            operation.error = "Une autre version de ce mémo a été enregistrée.";
            operation.updatedAt = new Date().toISOString();
            queue.put(operation);
            if (memo) {
              memo.localStatus = "CONFLICT";
              memos.put(memo);
            }
            if (typeof result.conflictId === "string" && result.remote && typeof result.remote === "object") {
              conflicts.put({
                id: result.conflictId,
                ownerId,
                memoId: operation.entityId,
                operationId: operation.id,
                operation: operation.operation,
                localPayload: operation.payload,
                remote: result.remote,
                status: "OPEN",
                createdAt: new Date().toISOString(),
              });
            }
            return;
          }
          operation.status = "FAILED";
          operation.error = typeof result.message === "string"
            ? result.message
            : typeof result.error === "string" ? result.error : "L’opération a été refusée.";
          operation.updatedAt = new Date().toISOString();
          queue.put(operation);
          if (memo) {
            memo.localStatus = "FAILED";
            memos.put(memo);
          }
        };
      };
    }));
  }

  function releaseQueue(ownerId, operationIds, message) {
    return withCurrentAccount(ownerId, () => transact(["queue"], "readwrite", (transaction) => {
      const store = transaction.objectStore("queue");
      for (const id of operationIds) {
        const request = store.get(id);
        request.onsuccess = () => {
          const operation = request.result;
          if (!operation || operation.ownerId !== ownerId || operation.status !== "PROCESSING") return;
          const delay = Math.min(60000, 1000 * (2 ** Math.min(operation.attempts || 1, 6)));
          operation.status = "PENDING";
          operation.error = message;
          operation.nextAttemptAt = new Date(Date.now() + delay).toISOString();
          operation.updatedAt = new Date().toISOString();
          store.put(operation);
        };
      }
    }));
  }

  function retryFailedOperation(ownerId, operationId) {
    requireAccountId(ownerId);
    return withCurrentAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction(["queue", "memos"], "readwrite");
      const queue = transaction.objectStore("queue");
      let retryId = null;
      let failure = null;
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event("memokit-offline-changed"));
        resolve(retryId);
      };
      transaction.onerror = () => reject(transaction.error || new Error("Impossible de préparer la nouvelle tentative."));
      transaction.onabort = () => reject(failure || transaction.error || new Error("La nouvelle tentative a été annulée."));

      const operationRequest = queue.get(operationId);
      operationRequest.onsuccess = () => {
        const operation = operationRequest.result;
        if (!operation || operation.ownerId !== ownerId || operation.status !== "FAILED") {
          failure = new Error("Cette opération n’est plus en échec.");
          transaction.abort();
          return;
        }
        const memoRequest = transaction.objectStore("memos").get([ownerId, operation.entityId]);
        memoRequest.onsuccess = () => {
          const memo = memoRequest.result;
          if (!memo) {
            failure = new Error("Le mémo local nécessaire à cette nouvelle tentative est introuvable.");
            transaction.abort();
            return;
          }
          const retry = {
            ...operation,
            id: crypto.randomUUID(),
            deviceId: operation.deviceId || getDeviceId(),
            payload: operation.operation === "CREATE" || operation.operation === "UPDATE"
              ? memoPayload(memo)
              : operation.operation === "FAVORITE"
                ? { isFavorite: memo.isFavorite === true }
                : operation.payload,
            status: "PENDING",
            attempts: 0,
            lastAttemptAt: null,
            updatedAt: new Date().toISOString(),
            error: null,
          };
          delete retry.nextAttemptAt;
          delete retry.conflictId;
          queue.delete(operation.id);
          queue.add(retry);
          retryId = retry.id;
        };
        memoRequest.onerror = () => {
          failure = memoRequest.error || new Error("Impossible de lire le mémo local.");
          transaction.abort();
        };
      };
      operationRequest.onerror = () => {
        failure = operationRequest.error || new Error("Impossible de lire l’opération en échec.");
        transaction.abort();
      };
    }))).then((retryId) => {
      window.dispatchEvent(new Event("memokit-sync-request"));
      return retryId;
    });
  }

  function applyRemoteChanges(ownerId, changes) {
    return withCurrentAccount(ownerId, () => transact(["memos", "queue"], "readwrite", (transaction) => {
      const memos = transaction.objectStore("memos");
      const queue = transaction.objectStore("queue");
      for (const change of changes) {
        const memo = change?.memo;
        if (!memo || typeof memo.id !== "string") continue;
        const request = queue.index("ownerEntity").getAll(
          IDBKeyRange.only([ownerId, memo.id]),
        );
        request.onsuccess = () => {
          const localOperations = request.result.filter((item) =>
            ["PENDING", "PROCESSING", "FAILED", "CONFLICT"].includes(item.status),
          );
          if (localOperations.length) return;
          const remoteMemo = {
            ...memo,
            ownerId,
            serverRevision: Number.isInteger(memo.revision) ? memo.revision : 0,
            serverFavorite: memo.isFavorite === true,
            cachedAt: new Date().toISOString(),
          };
          delete remoteMemo.localStatus;
          memos.put(remoteMemo);
        };
      }
    }));
  }

  function getConflicts(ownerId) {
    return withCurrentAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("conflicts", "readonly");
      const request = transaction.objectStore("conflicts").index("ownerCreated").getAll(
        IDBKeyRange.bound([ownerId, ""], [ownerId, "\uffff"]),
      );
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Impossible de lire les conflits locaux."));
    })));
  }

  function updateConflictRemote(ownerId, conflictId, remote) {
    return withCurrentAccount(ownerId, () => transact(["conflicts"], "readwrite", (transaction) => {
      const store = transaction.objectStore("conflicts");
      const request = store.get(conflictId);
      request.onsuccess = () => {
        if (!request.result || request.result.ownerId !== ownerId) return;
        store.put({ ...request.result, remote, updatedAt: new Date().toISOString() });
      };
    }));
  }

  function setConflictResolutionId(ownerId, conflictId, operationId) {
    return withCurrentAccount(ownerId, () => transact(["conflicts"], "readwrite", (transaction) => {
      const store = transaction.objectStore("conflicts");
      const request = store.get(conflictId);
      request.onsuccess = () => {
        if (!request.result || request.result.ownerId !== ownerId) return;
        store.put({ ...request.result, resolutionOperationId: operationId });
      };
    }));
  }

  function completeConflict(ownerId, conflictId, remoteMemo) {
    return withCurrentAccount(ownerId, () => transact(["memos", "queue", "conflicts"], "readwrite", (transaction) => {
      const conflicts = transaction.objectStore("conflicts");
      const conflictRequest = conflicts.get(conflictId);
      conflictRequest.onsuccess = () => {
        const conflict = conflictRequest.result;
        if (conflict && conflict.ownerId !== ownerId) return;
        const memoId = conflict?.memoId ?? remoteMemo?.id;
        if (typeof memoId !== "string") return;
        const queue = transaction.objectStore("queue");
        const operationsRequest = queue.index("ownerEntity").getAll(
          IDBKeyRange.only([ownerId, memoId]),
        );
        operationsRequest.onsuccess = () => {
          if (conflict) {
            for (const operation of operationsRequest.result) queue.delete(operation.id);
          }
          conflicts.delete(conflictId);
          if (!remoteMemo || typeof remoteMemo.id !== "string") return;
          if (!conflict && operationsRequest.result.some((item) =>
            ["PENDING", "PROCESSING", "CONFLICT", "FAILED"].includes(item.status),
          )) return;
          const memo = {
            ...remoteMemo,
            ownerId,
            serverRevision: Number.isInteger(remoteMemo.revision) ? remoteMemo.revision : 0,
            serverFavorite: remoteMemo.isFavorite === true,
            cachedAt: new Date().toISOString(),
          };
          delete memo.localStatus;
          transaction.objectStore("memos").put(memo);
        };
      };
    }));
  }

  function memoPayloadFor(ownerId, memoId) {
    return withCurrentAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("memos", "readonly");
      const request = transaction.objectStore("memos").get([ownerId, memoId]);
      request.onsuccess = () => resolve(request.result ? memoPayload(request.result) : null);
      request.onerror = () => reject(request.error || new Error("Impossible de lire la version locale du mémo."));
    })));
  }

  function getSyncState(ownerId) {
    return withCurrentAccount(ownerId, () => openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("syncState", "readonly");
      const request = transaction.objectStore("syncState").get(ownerId);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error || new Error("Impossible de lire l’état de synchronisation."));
    })));
  }

  function setSyncState(ownerId, state) {
    return withCurrentAccount(ownerId, () => transact(["syncState"], "readwrite", (transaction) => {
      transaction.objectStore("syncState").put({
        ownerId,
        ...state,
        updatedAt: new Date().toISOString(),
      });
    }));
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
    applyRemoteChanges,
    applySyncResult,
    cacheMemos,
    cacheOptions,
    cacheResources,
    clearAll,
    claimQueue,
    completeConflict,
    deleteMemo,
    filterMemos,
    getConflicts,
    getDeviceId,
    getDeviceName,
    getMemo,
    getMemos,
    getOptions,
    getPreferences,
    getQueue,
    getResources,
    getSyncState,
    getStorageEstimate,
    memoPayloadFor,
    normalizeQueue,
    recoverInterrupted,
    releaseQueue,
    reconcileAccount,
    recordView,
    retryFailedOperation,
    saveMemo,
    saveDeviceName,
    savePreferences,
    setSyncState,
    setConflictResolutionId,
    setFavorite,
    updateConflictRemote,
  };
})();

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { webcrypto } from "node:crypto";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const source = readFileSync(path.join(root, "public/pwa/offline-store.js"), "utf8");
const firstOwner = "550e8400-e29b-41d4-a716-446655440030";
const secondOwner = "550e8400-e29b-41d4-a716-446655440031";
const memoId = "550e8400-e29b-41d4-a716-446655440032";

function createLocalStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

function loadStore(factory, localStorage, { version = 2, hasIndexedDB = true, randomUUID = webcrypto.randomUUID.bind(webcrypto) } = {}) {
  const window = {
    localStorage,
    dispatchEvent() {},
    MemoKitOfflineStore: undefined,
  };
  if (hasIndexedDB) window.indexedDB = factory;
  const moduleSource = source.replace("const DATABASE_VERSION = 2;", `const DATABASE_VERSION = ${version};`);
  vm.runInNewContext(moduleSource, {
    window,
    indexedDB: factory,
    IDBKeyRange,
    localStorage,
    crypto: { randomUUID },
    Event: class Event {
      constructor(type) { this.type = type; }
    },
  });
  return window.MemoKitOfflineStore;
}

function memo(ownerId = firstOwner) {
  return {
    id: memoId,
    owner_id: ownerId,
    title: "Offline memo",
    memo_type: "NOTE",
    content: "Contenu local",
    created_at: "2026-03-01T10:00:00.000Z",
    updated_at: "2026-03-01T10:00:00.000Z",
    deleted_at: null,
    isFavorite: false,
  };
}

function openDatabase(factory) {
  return new Promise((resolve, reject) => {
    const request = factory.open("memokit-offline");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

test("initializes IndexedDB stores and preserves rows through a version upgrade", async () => {
  const factory = new IDBFactory();
  const localStorage = createLocalStorage();
  const versionOne = loadStore(factory, localStorage);
  await versionOne.cacheMemos(firstOwner, [memo()]);

  const database = await openDatabase(factory);
  assert.equal(database.version, 2);
  for (const storeName of ["memos", "options", "resources", "attachments", "queue", "preferences", "conflicts", "syncState"]) {
    assert.equal(database.objectStoreNames.contains(storeName), true);
  }
  database.close();

  const versionThree = loadStore(factory, localStorage, { version: 3 });
  assert.equal((await versionThree.getMemo(firstOwner, memoId)).title, "Offline memo");
  const upgraded = await openDatabase(factory);
  assert.equal(upgraded.version, 3);
  upgraded.close();
});

test("persists local memo edits and queued operations across store reloads", async () => {
  const factory = new IDBFactory();
  const localStorage = createLocalStorage();
  const firstStore = loadStore(factory, localStorage);
  await firstStore.reconcileAccount(firstOwner);
  await firstStore.cacheMemos(firstOwner, [memo()]);
  await firstStore.saveMemo(firstOwner, { ...memo(), title: "Unsynced edit" }, "UPDATE");
  await firstStore.setFavorite(firstOwner, memoId, true);
  await firstStore.savePreferences(firstOwner, { theme: "DARK", density: "compact" });

  const reloadedStore = loadStore(factory, localStorage);
  const savedMemo = await reloadedStore.getMemo(firstOwner, memoId);
  const queue = await reloadedStore.getQueue(firstOwner);
  assert.equal(savedMemo.title, "Unsynced edit");
  assert.equal(savedMemo.isFavorite, true);
  assert.deepEqual(await reloadedStore.getPreferences(firstOwner), { theme: "DARK", density: "compact" });
  assert.deepEqual(queue.map((operation) => operation.operation).sort(), ["FAVORITE", "UPDATE"]);
  assert.ok(queue.every((operation) => operation.status === "PENDING" && operation.ownerId === firstOwner));
});

test("coalesces an offline create and later edits into one idempotent queue entry", async () => {
  const store = loadStore(new IDBFactory(), createLocalStorage());
  await store.reconcileAccount(firstOwner);
  const created = { ...memo(), revision: undefined, serverRevision: 0 };
  await store.saveMemo(firstOwner, created, "CREATE");
  await store.saveMemo(firstOwner, { ...created, title: "Final title", content: "Final content" }, "UPDATE");
  await store.setFavorite(firstOwner, memoId, true);

  const queue = await store.getQueue(firstOwner);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].operation, "CREATE");
  assert.equal(queue[0].payload.title, "Final title");
  assert.equal(queue[0].payload.content, "Final content");
  assert.equal(queue[0].payload.isFavorite, true);
});

test("cancels a create and its local changes when deleted before any send attempt", async () => {
  const store = loadStore(new IDBFactory(), createLocalStorage());
  await store.reconcileAccount(firstOwner);
  await store.saveMemo(firstOwner, { ...memo(), revision: undefined }, "CREATE");
  await store.setFavorite(firstOwner, memoId, true);
  await store.deleteMemo(firstOwner, memoId);
  assert.equal((await store.getQueue(firstOwner)).length, 0);
  assert.equal(await store.getMemo(firstOwner, memoId), null);
});

test("coalesces pending edits and keeps a delete after an in-flight create", async () => {
  const store = loadStore(new IDBFactory(), createLocalStorage());
  await store.reconcileAccount(firstOwner);
  await store.cacheMemos(firstOwner, [{ ...memo(), revision: 4 }]);
  await store.saveMemo(firstOwner, { ...memo(), title: "First edit" }, "UPDATE");
  await store.saveMemo(firstOwner, { ...memo(), title: "Latest edit" }, "UPDATE");
  let queue = await store.getQueue(firstOwner);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].payload.title, "Latest edit");
  assert.equal(queue[0].baseRevision, 4);

  const createStore = loadStore(new IDBFactory(), createLocalStorage());
  await createStore.reconcileAccount(firstOwner);
  await createStore.saveMemo(firstOwner, { ...memo(), revision: undefined }, "CREATE");
  await createStore.claimQueue(firstOwner, 25);
  await createStore.deleteMemo(firstOwner, memoId);
  queue = await createStore.getQueue(firstOwner);
  assert.deepEqual(queue.map((item) => [item.operation, item.status]).sort(), [
    ["CREATE", "PROCESSING"],
    ["DELETE", "PENDING"],
  ]);
});

test("retries an ambiguously sent create unchanged before syncing its tombstone", async () => {
  const store = loadStore(new IDBFactory(), createLocalStorage());
  await store.reconcileAccount(firstOwner);
  await store.saveMemo(firstOwner, { ...memo(), revision: undefined }, "CREATE");
  let [create] = await store.claimQueue(firstOwner, 25);
  const originalPayload = create.payload;
  await store.releaseQueue(firstOwner, [create.id], "Connexion interrompue.");
  await store.deleteMemo(firstOwner, memoId);
  await store.normalizeQueue(firstOwner);

  let queue = await store.getQueue(firstOwner);
  create = queue.find((item) => item.operation === "CREATE");
  let deletion = queue.find((item) => item.operation === "DELETE");
  assert.deepEqual(create.payload, originalPayload);
  assert.equal(create.attempts, 1);
  assert.equal(deletion.status, "PENDING");

  assert.equal((await store.claimQueue(firstOwner, 25)).length, 0);
  await new Promise((resolve) => setTimeout(resolve, 2200));
  [create] = await store.claimQueue(firstOwner, 25);
  await store.applySyncResult(firstOwner, { id: create.id, status: "ACCEPTED", revision: 1 });
  [deletion] = await store.claimQueue(firstOwner, 25);
  assert.equal(deletion.operation, "DELETE");
  assert.equal(deletion.baseRevision, 1);
});

test("uses a stable device id and preserves pending local edits over remote changes", async () => {
  const localStorage = createLocalStorage();
  const store = loadStore(new IDBFactory(), localStorage);
  await store.reconcileAccount(firstOwner);
  const deviceId = store.getDeviceId();
  assert.equal(store.getDeviceId(), deviceId);
  store.saveDeviceName("Téléphone");
  assert.equal(store.getDeviceName(), "Téléphone");
  assert.throws(() => store.saveDeviceName(" "));

  await store.cacheMemos(firstOwner, [memo()]);
  await store.saveMemo(firstOwner, { ...memo(), title: "Local pending" }, "UPDATE");
  await store.applyRemoteChanges(firstOwner, [{
    cursor: 15,
    memo: { ...memo(), title: "Remote update", revision: 2 },
  }]);
  assert.equal((await store.getMemo(firstOwner, memoId)).title, "Local pending");
});

test("keeps local edits when a stale server snapshot is cached and isolates account transitions", async () => {
  const factory = new IDBFactory();
  const localStorage = createLocalStorage();
  const store = loadStore(factory, localStorage);
  await store.cacheMemos(firstOwner, [memo()]);
  await store.saveMemo(firstOwner, { ...memo(), title: "Pending local value" }, "UPDATE");
  await store.cacheMemos(firstOwner, [memo()]);
  assert.equal((await store.getMemo(firstOwner, memoId)).title, "Pending local value");

  assert.deepEqual(await store.getMemos(secondOwner), []);
  assert.equal(store.activeAccountId(), secondOwner);
  assert.deepEqual(await store.getMemos(firstOwner), []);
  assert.equal(store.activeAccountId(), firstOwner);
});

test("records logical deletion and reports unavailable IndexedDB instead of succeeding", async () => {
  const factory = new IDBFactory();
  const localStorage = createLocalStorage();
  const store = loadStore(factory, localStorage);
  await store.cacheMemos(firstOwner, [memo()]);
  await store.deleteMemo(firstOwner, memoId);
  const deletedMemo = await store.getMemo(firstOwner, memoId);
  assert.equal(typeof deletedMemo.deleted_at, "string");
  assert.equal((await store.getQueue(firstOwner))[0].operation, "DELETE");
  await store.clearAll();
  assert.equal(store.activeAccountId(), null);

  const unavailableStore = loadStore(factory, createLocalStorage(), { hasIndexedDB: false });
  await assert.rejects(unavailableStore.getMemos(firstOwner), /IndexedDB n’est pas disponible/);
});

test("retries a failed operation with a fresh id and the latest local payload", async () => {
  const store = loadStore(new IDBFactory(), createLocalStorage());
  await store.reconcileAccount(firstOwner);
  await store.cacheMemos(firstOwner, [{ ...memo(), revision: 3 }]);
  await store.saveMemo(firstOwner, { ...memo(), title: "Rejected edit" }, "UPDATE");
  const [failed] = await store.claimQueue(firstOwner, 25);
  await store.applySyncResult(firstOwner, { id: failed.id, status: "FAILED", error: "invalid_payload" });
  await store.saveMemo(firstOwner, { ...memo(), title: "Corrected edit" }, "UPDATE");

  const retryId = await store.retryFailedOperation(firstOwner, failed.id);
  const queue = await store.getQueue(firstOwner);
  const retry = queue.find((item) => item.id === retryId);
  assert.notEqual(retryId, failed.id);
  assert.equal(queue.some((item) => item.id === failed.id), false);
  assert.equal(retry.status, "PENDING");
  assert.equal(retry.payload.title, "Corrected edit");
});

test("coalesces repeated edits even when an id generator reuses the pending operation id", async () => {
  const factory = new IDBFactory();
  const localStorage = createLocalStorage();
  const store = loadStore(factory, localStorage, { randomUUID: () => "same-queue-id" });
  await store.cacheMemos(firstOwner, [memo()]);
  await store.saveMemo(firstOwner, { ...memo(), title: "First pending edit" }, "UPDATE");

  await store.saveMemo(firstOwner, { ...memo(), title: "Second pending edit" }, "UPDATE");
  assert.equal((await store.getMemo(firstOwner, memoId)).title, "Second pending edit");
  const queue = await store.getQueue(firstOwner);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].payload.title, "Second pending edit");
});

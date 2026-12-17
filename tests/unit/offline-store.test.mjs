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

function loadStore(factory, localStorage, { version = 1, hasIndexedDB = true, randomUUID = webcrypto.randomUUID.bind(webcrypto) } = {}) {
  const window = {
    localStorage,
    dispatchEvent() {},
    MemoKitOfflineStore: undefined,
  };
  if (hasIndexedDB) window.indexedDB = factory;
  const moduleSource = source.replace("const DATABASE_VERSION = 1;", `const DATABASE_VERSION = ${version};`);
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
  assert.equal(database.version, 1);
  for (const storeName of ["memos", "options", "resources", "attachments", "queue", "preferences"]) {
    assert.equal(database.objectStoreNames.contains(storeName), true);
  }
  database.close();

  const versionTwo = loadStore(factory, localStorage, { version: 2 });
  assert.equal((await versionTwo.getMemo(firstOwner, memoId)).title, "Offline memo");
  const upgraded = await openDatabase(factory);
  assert.equal(upgraded.version, 2);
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

test("rejects a failed local write and leaves the previous memo intact", async () => {
  const factory = new IDBFactory();
  const localStorage = createLocalStorage();
  const store = loadStore(factory, localStorage, { randomUUID: () => "same-queue-id" });
  await store.cacheMemos(firstOwner, [memo()]);
  await store.saveMemo(firstOwner, { ...memo(), title: "First pending edit" }, "UPDATE");

  await assert.rejects(
    store.saveMemo(firstOwner, { ...memo(), title: "Second pending edit" }, "UPDATE"),
  );
  assert.equal((await store.getMemo(firstOwner, memoId)).title, "First pending edit");
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function loadOfflineStore() {
  const window = {
    localStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
    dispatchEvent: () => {},
    MemoKitOfflineStore: undefined,
  };
  vm.runInNewContext(readFileSync(path.join(root, "public/pwa/offline-store.js"), "utf8"), {
    window,
    localStorage: window.localStorage,
  });
  return window.MemoKitOfflineStore;
}

test("offline memo search and filters only return matching, non-deleted cached memos", () => {
  const store = loadOfflineStore();
  const memos = [
    {
      id: "one",
      title: "Déployer React",
      content: "npm run build",
      memo_type: "COMMAND",
      technology_id: "react",
      category: { id: "frontend", name: "Frontend" },
      tags: [{ id: "deploy", name: "Déploiement" }],
      isFavorite: true,
      collection_id: "work",
      localLastViewedAt: "2026-03-02T10:00:00.000Z",
      updated_at: "2026-03-01T10:00:00.000Z",
    },
    {
      id: "two",
      title: "SQL sauvegarde",
      content: "pg_dump",
      memo_type: "SQL",
      technology_id: "postgres",
      category: { id: "backend", name: "Backend" },
      tags: [],
      isFavorite: false,
      collection_id: null,
      updated_at: "2026-03-03T10:00:00.000Z",
    },
    { id: "deleted", title: "Déployer React", deleted_at: "2026-03-04T10:00:00.000Z" },
  ];

  assert.deepEqual(
    store.filterMemos(memos, { query: "DÉPLOIEMENT", favorite: true, type: "COMMAND", category: "frontend", technology: "react", collection: "work", tags: ["deploy"] }).map((memo) => memo.id),
    ["one"],
  );
  assert.deepEqual(store.filterMemos(memos, { recent: true }).map((memo) => memo.id), ["one"]);
  assert.deepEqual(store.filterMemos(memos, { query: "absent" }), []);
});

test("service worker never intercepts private API or mutation requests and falls back only to static offline shell", async () => {
  const handlers = new Map();
  const puts = [];
  const shellResponse = { offline: true };
  const staticResponse = {
    ok: true,
    type: "basic",
    headers: {
      has: () => false,
      get: (name) => name === "content-type" ? "text/css" : null,
    },
    clone() { return this; },
  };
  const fontResponse = {
    ...staticResponse,
    headers: {
      has: () => false,
      get: (name) => name === "content-type" ? "font/woff2" : null,
    },
  };
  const cache = {
    match: async (key) => key === "/pwa/offline.html" ? shellResponse : null,
    put: async (...args) => puts.push(args),
    addAll: async () => {},
  };
  const caches = {
    open: async () => cache,
    keys: async () => ["memokit-static-v0", "memokit-static-v1", "other-cache"],
    delete: async () => true,
  };
  const self = {
    location: { origin: "https://memokit.test" },
    addEventListener: (name, callback) => handlers.set(name, callback),
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  const context = {
    self,
    caches,
    URL,
    Response: { error: () => ({ error: true }) },
    fetch: async (request) => {
      if (request.url.endsWith("/pwa/offline.css")) return staticResponse;
      if (request.url.endsWith(".woff2")) return fontResponse;
      throw new Error("offline");
    },
  };
  vm.runInNewContext(readFileSync(path.join(root, "public/sw.js"), "utf8"), context);

  function fetchEvent(request) {
    let response;
    handlers.get("fetch")({ request, respondWith: (promise) => { response = promise; } });
    return response;
  }

  assert.equal(fetchEvent({ method: "GET", mode: "cors", url: "https://memokit.test/api/private" }), undefined);
  assert.equal(fetchEvent({ method: "POST", mode: "cors", url: "https://memokit.test/memos" }), undefined);
  assert.equal(fetchEvent({ method: "HEAD", mode: "cors", url: "https://memokit.test/sw.js" }), undefined);
  assert.equal(await fetchEvent({ method: "GET", mode: "cors", url: "https://memokit.test/pwa/offline.css" }), staticResponse);
  assert.equal(await fetchEvent({ method: "GET", mode: "cors", url: "https://memokit.test/_next/static/media/test.woff2" }), fontResponse);
  assert.deepEqual(
    await fetchEvent({ method: "GET", mode: "navigate", url: "https://memokit.test/memos" }),
    shellResponse,
  );
  assert.equal(puts.length, 2);
  assert.equal(puts[0][0].url, "https://memokit.test/pwa/offline.css");
  assert.equal(puts[1][0].url, "https://memokit.test/_next/static/media/test.woff2");

  const deletedCaches = [];
  const activationCaches = {
    keys: async () => ["memokit-static-v5", "memokit-static-v6", "memokit-static-v7", "unrelated"],
    delete: async (key) => deletedCaches.push(key),
  };
  let activation;
  const activationContext = {
    self: {
      ...self,
      addEventListener: (name, callback) => {
        if (name === "activate") activation = callback;
      },
      clients: { claim: async () => {} },
    },
    caches: activationCaches,
    URL,
    Response,
    fetch: context.fetch,
  };
  vm.runInNewContext(readFileSync(path.join(root, "public/sw.js"), "utf8"), activationContext);
  await activation({ waitUntil: (promise) => promise });
  assert.deepEqual(deletedCaches, ["memokit-static-v5", "memokit-static-v6"]);
  assert.equal(puts.length, 2);
});

test("offline storage does not define or persist Supabase authentication tokens", () => {
  const source = readFileSync(path.join(root, "public/pwa/offline-store.js"), "utf8");
  assert.match(source, /const STORE_NAMES = \["memos", "options", "resources", "attachments", "queue", "preferences", "conflicts", "syncState"\]/);
  assert.doesNotMatch(source, /access_token|refresh_token|service_role/i);
});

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
  const logoResponse = {
    ...staticResponse,
    headers: {
      has: () => false,
      get: (name) => name === "content-type" ? "image/png" : null,
    },
  };
  const cachedAssets = new Map();
  const cacheKey = (key) => typeof key === "string" ? key : new URL(key.url).pathname;
  const cache = {
    match: async (key) => cachedAssets.get(cacheKey(key)) ?? (cacheKey(key) === "/pwa/offline.html" ? shellResponse : null),
    put: async (key, response) => {
      puts.push([key, response]);
      cachedAssets.set(cacheKey(key), response);
    },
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
      if (request.url.endsWith("/logo.png") || request.url.endsWith("/icon.png")) return logoResponse;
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
  assert.equal(await fetchEvent({ method: "GET", mode: "cors", url: "https://memokit.test/logo.png" }), logoResponse);
  assert.equal(await fetchEvent({ method: "GET", mode: "cors", url: "https://memokit.test/icon.png" }), logoResponse);
  assert.deepEqual(
    await fetchEvent({ method: "GET", mode: "navigate", url: "https://memokit.test/memos" }),
    shellResponse,
  );
  assert.equal(puts.length, 4);
  assert.equal(puts[0][0].url, "https://memokit.test/pwa/offline.css");
  assert.equal(puts[1][0].url, "https://memokit.test/_next/static/media/test.woff2");
  assert.equal(puts[2][0].url, "https://memokit.test/logo.png");
  assert.equal(puts[3][0].url, "https://memokit.test/icon.png");
  context.fetch = async () => { throw new Error("offline"); };
  assert.equal(
    await fetchEvent({ method: "GET", mode: "cors", url: "https://memokit.test/logo.png" }),
    logoResponse,
  );

  const deletedCaches = [];
  const activationCaches = {
    keys: async () => ["memokit-static-v5", "memokit-static-v6", "memokit-static-v7", "memokit-static-v8", "unrelated"],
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
  assert.deepEqual(deletedCaches, ["memokit-static-v5", "memokit-static-v6", "memokit-static-v7"]);
  assert.equal(puts.length, 4);
});

test("offline shell opens a newly saved memo locally and explains an expired server session", async () => {
  const content = {
    innerHTML: "",
    querySelectorAll: () => [],
  };
  const sessionNotice = { hidden: true, textContent: "" };
  const syncStatus = { textContent: "" };
  const connection = { textContent: "" };
  const clearButton = { hidden: false, addEventListener() {} };
  const button = { addEventListener() {} };
  const memo = {
    id: "550e8400-e29b-41d4-a716-446655440032",
    title: "Mémo local",
    memo_type: "NOTE",
    content: "Contenu conservé",
    localStatus: "PENDING",
    serverRevision: 0,
    deleted_at: null,
  };
  const store = {
    activeAccountId: () => "550e8400-e29b-41d4-a716-446655440030",
    getPreferences: async () => null,
    getMemos: async () => [memo],
    getOptions: async () => [],
    getResources: async () => [],
    getQueue: async () => [
      { status: "PENDING" },
      { status: "FAILED" },
      { status: "CONFLICT" },
    ],
    recordView: async () => {},
  };
  const elements = new Map([
    ["offline-content", content],
    ["offline-session-notice", sessionNotice],
    ["offline-sync-status", syncStatus],
    ["connection-state", connection],
    ["clear-local-data", clearButton],
    ["toggle-favorite", button],
    ["delete-memo", button],
    ["copy-content", button],
  ]);
  const window = {
    MemoKitOfflineStore: store,
    addEventListener() {},
  };
  const document = {
    getElementById: (id) => elements.get(id) ?? button,
    body: { classList: { add() {} } },
  };

  vm.runInNewContext(readFileSync(path.join(root, "public/pwa/offline-app.js"), "utf8"), {
    window,
    document,
    URL,
    location: {
      href: `https://memokit.test/pwa/offline.html?path=%2Fmemos%2F${memo.id}&session=expired`,
      origin: "https://memokit.test",
      pathname: "/pwa/offline.html",
      search: `?path=%2Fmemos%2F${memo.id}&session=expired`,
    },
    navigator: { onLine: false },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.match(content.innerHTML, /Mémo local/);
  assert.match(content.innerHTML, /Enregistré sur cet appareil, en attente de synchronisation/);
  assert.equal(sessionNotice.hidden, false);
  assert.match(sessionNotice.textContent, /session Supabase doit être renouvelée/);
  assert.match(syncStatus.textContent, /1 modification\(s\) en attente d’envoi/);
  assert.match(syncStatus.textContent, /1 opération\(s\) en échec/);
  assert.match(syncStatus.textContent, /1 conflit\(s\) à résoudre/);
});

test("offline storage does not define or persist Supabase authentication tokens", () => {
  const source = readFileSync(path.join(root, "public/pwa/offline-store.js"), "utf8");
  assert.match(source, /const STORE_NAMES = \["memos", "options", "resources", "attachments", "queue", "preferences", "conflicts", "syncState"\]/);
  assert.doesNotMatch(source, /access_token|refresh_token|service_role/i);
});

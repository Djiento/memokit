const CACHE_PREFIX = "memokit-static-";
const CACHE_NAME = `${CACHE_PREFIX}v8`;
const PRECACHE_URLS = [
  "/pwa/offline.html",
  "/pwa/offline.css",
  "/pwa/offline-store.js",
  "/pwa/offline-app.js",
  "/pwa/icon-192.png",
  "/pwa/icon-512.png",
  "/pwa/icon-maskable-512.png",
  "/logo.png",
  "/icon.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)));
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "APPLY_UPDATE") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function isAllowedStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/pwa/") ||
    url.pathname === "/logo.png" ||
    url.pathname === "/icon.png" ||
    url.pathname === "/manifest.webmanifest";
}

function cacheableStaticResponse(response) {
  if (!response || !response.ok || response.type !== "basic" || response.headers.has("set-cookie")) return false;
  const cacheControl = response.headers.get("cache-control") || "";
  if (/\b(private|no-store)\b/i.test(cacheControl)) return false;
  const contentType = response.headers.get("content-type") || "";
  return /^(text\/css|text\/javascript|application\/javascript|image\/|font\/|application\/(?:font-woff|vnd\.ms-fontobject|x-font-ttf|x-font-opentype|manifest\+json))/i.test(contentType);
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const offlineShell = await cache.match("/pwa/offline.html");
        return offlineShell || Response.error();
      }),
    );
    return;
  }

  if (!isAllowedStaticAsset(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (cacheableStaticResponse(response)) await cache.put(request, response.clone());
    return response;
  })());
});

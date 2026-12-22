/* TeachPad service worker 20261112111028 */
const VERSION = "20261112111028";
const PRECACHE = "teachpad-precache-" + VERSION;
const STATIC = "teachpad-static-" + VERSION;
const MEDIA = "teachpad-media-" + VERSION;
const OFFLINE_URL = "/offline";
const MEDIA_LIMIT = 150;
const MEDIA_PREFIXES = ["/icons/", "/assets/", "/landing/", "/avatars/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE);
      const response = await fetch(OFFLINE_URL, { cache: "reload" });
      if (!response.ok) throw new Error("offline page unavailable: " + response.status);
      await cache.put(OFFLINE_URL, response.clone());
      // The offline page only renders offline if the chunks it loads are
      // cached too; pull them out of the HTML it was served with.
      const html = await response.text();
      // Attribute values sit between quotes; no bracketed regex here because
      // Tailwind scans lib/ for class names and chokes on character classes.
      const assets = Array.from(new Set(html.split(/["']/).filter((token) => token.startsWith("/_next/static/"))));
      await Promise.all(
        assets.map((url) => cache.add(url).catch(() => undefined))
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PRECACHE, STATIC, MEDIA]);
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name.startsWith("teachpad-") && !keep.has(name)).map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

const trim = async (cacheName, limit) => {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= limit) return;
  await Promise.all(keys.slice(0, keys.length - limit).map((key) => cache.delete(key)));
};

const cacheFirst = async (request, cacheName) => {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
};

const staleWhileRevalidate = async (request, cacheName) => {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const refresh = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone());
        trim(cacheName, MEDIA_LIMIT);
      }
      return response;
    })
    .catch(() => undefined);
  return hit || (await refresh) || Response.error();
};

const navigate = async (request) => {
  try {
    return await fetch(request);
  } catch (_) {
    const cache = await caches.open(PRECACHE);
    const offline = await cache.match(OFFLINE_URL);
    return offline || Response.error();
  }
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.headers.has("range")) return;

  if (request.mode === "navigate") {
    event.respondWith(navigate(request));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC));
    return;
  }
  if (MEDIA_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(staleWhileRevalidate(request, MEDIA));
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

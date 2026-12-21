/* SINERGY PIBG service worker (PRD NFR-04, PWA).
 * Built by vite.config.js, which fills in VERSION and PRECACHE.
 *
 * What is cached
 *   - The app shell (HTML, JS, CSS, icons): precached, so the portal opens offline.
 *   - Public data only: GET requests to the public_* views, settings and tasks made
 *     WITHOUT a signed-in user. Network first; the saved copy is used only offline.
 *   - Public images (QR, products, announcements): served from cache, refreshed in background.
 * Never cached
 *   - Anything sent by a signed-in admin, any write (POST/PATCH/DELETE), auth, RPC calls,
 *     private files and signed links. Admin data therefore never stays on a shared phone.
 */
const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const SHELL = `sinergy-shell-${VERSION}`;
const DATA = "sinergy-data-v1";
const IMAGES = "sinergy-img-v1";
const MAX_DATA = 80;
const MAX_IMAGES = 60;

const PUBLIC_REST = /^\/rest\/v1\/(public_[a-z_]+|settings|tasks)$/;
const PUBLIC_STORAGE = /^\/storage\/v1\/object\/public\//;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("sinergy-shell-") && key !== SHELL) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

// The page asks the new version to take over when the user taps "Muat semula".
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "CLEAR_DATA") event.waitUntil(caches.delete(DATA));
});

// True when the request carries no signed-in user (anon JWT or a publishable key).
function isAnonymous(request) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return true;
  if (!token.startsWith("eyJ")) return token.startsWith("sb_publishable_");
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.role === "anon";
  } catch {
    return false;
  }
}

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function networkFirst(request, cacheName, timeoutMs) {
  const cache = await caches.open(cacheName);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
    ]);
    if (response.ok) {
      await cache.put(request, response.clone());
      trim(cacheName, MAX_DATA);
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) {
      // Tell open pages they are looking at saved data, so they can show the offline banner.
      self.clients.matchAll().then((list) => list.forEach((c) => c.postMessage({ type: "SERVED_FROM_CACHE" })));
      return cached;
    }
    throw err;
  }
}

async function staleWhileRevalidate(event, cacheName, max) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  const refresh = fetch(event.request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(event.request, response.clone());
        trim(cacheName, max);
      }
      return response;
    })
    .catch(() => cached);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  return refresh;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Page loads: network first, the saved shell when offline (hash routing = one page).
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(request, { ignoreSearch: true })) || caches.match("./index.html")),
    );
    return;
  }

  if (url.origin === self.location.origin) {
    // Built files have content hashes, so a cached copy is always correct.
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
    return;
  }

  if (url.hostname.endsWith(".supabase.co")) {
    if (PUBLIC_REST.test(url.pathname) && isAnonymous(request)) {
      event.respondWith(networkFirst(request, DATA, 6000));
    } else if (PUBLIC_STORAGE.test(url.pathname)) {
      event.respondWith(staleWhileRevalidate(event, IMAGES, MAX_IMAGES));
    }
    // Everything else (auth, RPC, admin reads, signed links) goes straight to the network.
  }
});

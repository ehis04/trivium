/* Trivium service worker: keeps the app shell and every JSON answer the app has read, so it works with no connection. */
const VERSION = "v4";
const SHELL = `trivium-shell-${VERSION}`;
const DATA = `trivium-data-${VERSION}`;
const PAGES = ["/", "/teams/", "/team/", "/matches/", "/match/", "/compare/", "/matchup/", "/pitch/", "/graphs/", "/tournaments/", "/overview/", "/ask/", "/methods/", "/tables/", "/privacy/", "/credits/"];
const PRECACHE = [...PAGES, "/offline.html", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/photos/hero.webp", "/photos/pitch.webp", "/photos/crowd.webp"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((c) => Promise.allSettled(PRECACHE.map((url) => c.add(url)))) // one missing file must not stop the install
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, DATA].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fresh = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => undefined);
  return cached || (await fresh) || new Response(JSON.stringify({ detail: "offline" }), { status: 503, headers: { "Content-Type": "application/json" } });
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function navigation(request) {
  const cache = await caches.open(SHELL);
  const key = new URL(request.url).pathname;
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(key, response.clone());
    return response;
  } catch {
    return (await cache.match(key)) || (await cache.match("/")) || (await cache.match("/offline.html"));
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") return event.respondWith(navigation(request));
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/_next/static/")) return event.respondWith(cacheFirst(request, SHELL));
    return event.respondWith(staleWhileRevalidate(request, SHELL));
  }
  if ((request.headers.get("accept") || "").includes("application/json")) {
    return event.respondWith(staleWhileRevalidate(request, DATA));
  }
});

/* Service worker for Saras private side.
 * Caches the static shell and the encrypted file.
 * Never caches decrypted wedding data.
 */
const CACHE = "sara-shell-v6";
const SHELL = [
  "/sara/",
  "/sara/index.html",
  "/sara/styles.css",
  "/sara/app.js",
  "/sara/manifest.webmanifest",
  "/sara/fonts/pacifico.woff2",
  "/sara/apple-touch-icon.png",
  "/sara/icons/icon-192.png",
  "/sara/icons/icon-512.png",
  "/sara/icons/icon-512-maskable.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith("/sara/")) return;

  if (url.pathname.endsWith("/data.enc.json") || url.pathname === "/sara/data.enc.json") {
    event.respondWith(networkFirstEncrypted(request));
    return;
  }

  event.respondWith(cacheFirst(request));
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

async function networkFirstEncrypted(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, { cache: "no-store" });
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

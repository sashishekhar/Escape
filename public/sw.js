// Escape service worker: keeps the last-seen pages available on a spotty commute connection.
// Pages: network first, falling back to the cached copy. Build assets: cache first (they're content-hashed).
const PAGES = "escape-pages-v1";
const ASSETS = "escape-assets-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![PAGES, ASSETS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Today sends the reading pages on its list (/problems/…, /learn/…) so they open offline on the commute.
// Already-cached pages are left alone; the network-first handler below refreshes them on each visit.
self.addEventListener("message", (event) => {
  const { type, urls } = event.data || {};
  if (type !== "precache" || !Array.isArray(urls)) return;
  const pages = urls.filter((u) => typeof u === "string" && /^\/(problems|learn)\/[\w-]+$/.test(u)).slice(0, 40);
  event.waitUntil(
    caches.open(PAGES).then((cache) =>
      Promise.all(
        pages.map((u) =>
          cache.match(u).then((hit) =>
            hit
              ? null
              : fetch(u, { credentials: "same-origin" })
                  .then((res) => (res.ok && !res.redirected && !res.headers.has("x-escape-demo") ? cache.put(u, res) : null))
                  .catch(() => null)
          )
        )
      )
    )
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || /\.(png|ico|svg)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(ASSETS).then((c) => c.put(request, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          // Demo pages (proxy.ts sets x-escape-demo) are temporary and never kept for offline use
          if (res.ok && !res.headers.has("x-escape-demo")) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(request)
            .then((hit) => hit || new Response("Offline, and this page hasn't been opened before.", { status: 503 }))
        )
    );
  }
});

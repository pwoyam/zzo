// public/sw.js — Zzo service worker.
// - App shell + static assets: stale-while-revalidate (fast, updates in the background).
// - Navigations: network-first with the cached shell as offline fallback.
// - /api/*: network-only. Auth responses, live stats and the WebSocket upgrade are
//   never written to the cache.
const VERSION = 'zzo-shell-v2';
const SHELL = [
  '/',
  '/index.html',
  '/style.css',
  '/app.js',
  '/scene.js',
  '/menus.js',
  '/audio.js',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await Promise.all(
        SHELL.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {
            // One missing asset must not block the whole install.
          }),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return; // Google sign-in, fonts, three.js CDN

  // Never cache API calls (auth cookies, live stats, WebSocket handshakes).
  if (url.pathname.startsWith('/api/')) {
    e.respondWith(fetch(req));
    return;
  }

  // Page navigations: network-first so a deploy is picked up immediately; offline → cached shell.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          // Only the app shell itself refreshes the cached '/'; other pages (e.g. /admin.html)
          // must not overwrite it.
          if (res && res.ok && (url.pathname === '/' || url.pathname === '/index.html')) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match('/'))),
    );
    return;
  }

  // Static assets: return the cached copy right away and refresh it in the background.
  e.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    }),
  );
});

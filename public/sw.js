/**
 * GetSchool's service worker.
 *
 * Deliberately small, and deliberately timid. A service worker is the only
 * piece of a web app that can outlive a bad deploy — it keeps serving whatever
 * it cached to every phone that ever visited, and a school cannot be told to
 * clear its browser storage. So this file does the least that makes the app
 * installable and survivable on a Nigerian mobile connection, and nothing more:
 *
 *   navigations      network first. The app shell is cached as a fallback, so a
 *                    parent who opens the installed icon on a dead connection
 *                    gets the app rather than the dinosaur — but a parent with
 *                    any connection at all always gets the current deploy.
 *
 *   /assets/*        cache first. Vite fingerprints these, so the name changes
 *                    whenever the bytes do and a stale hit is impossible.
 *
 *   icons, manifest  stale while revalidating. Small, rarely changed, and worth
 *                    having instantly.
 *
 *   everything else  untouched, and that is the important line. Firestore,
 *                    Cloudinary and Google Fonts are all cross-origin and none
 *                    of them go anywhere near this cache. A results portal that
 *                    served yesterday's marks out of a cache would be worse
 *                    than one that was simply offline.
 *
 * Nothing under /portal is precached. It is all behind a login, and a shared
 * phone is the normal case in a Nigerian household — one family member's
 * results must not be sitting in a cache for the next person who opens the app.
 */

/* Bumped when a precached file changes identity rather than content — the
   icons were redrawn, and a device holding 'gs-v1' would keep serving the old
   logo from its cache for as long as it lived. A new name drops the old
   caches entirely on the next activation. */
const VERSION = 'gs-v2';
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const STATIC = `${VERSION}-static`;
const SHELL_URL = '/index.html';

/** The smallest set that makes a cold, offline launch show something. */
const PRECACHE = [SHELL_URL, '/manifest.webmanifest', '/icon.svg', '/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      // `reload` so a stale HTTP cache entry is not what gets enshrined for the
      // life of this version.
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** The page can ask a waiting worker to take over immediately. */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING' || event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

/* ----------------------------------------------------------- strategies */

async function networkFirst(request) {
  const cache = await caches.open(SHELL);
  try {
    const response = await fetch(request);
    // Keep one copy of the shell, under one key. Caching per-route would store
    // the same index.html a dozen times and evict something that mattered.
    if (response.ok) cache.put(SHELL_URL, response.clone());
    return response;
  } catch {
    return (await cache.match(SHELL_URL)) ?? Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;

  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => hit ?? Response.error());
  return hit ?? network;
}

/* --------------------------------------------------------------- routing */

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only ever GET. A mark being saved must reach the network or fail loudly.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cross-origin is somebody else's problem: Firestore, Cloudinary, Resend,
  // Google Fonts. Let the browser do exactly what it would without us.
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, ASSETS));
    return;
  }

  if (/\.(?:png|svg|ico|webmanifest|woff2)$/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, STATIC));
  }
});

/* ------------------------------------------------------ game mode alerts */
/* The farm in Game mode can show a notification ("your maize needs water").
   Tapping it opens the farm, or focuses a tab that is already open. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/game/app/farm/play';
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of all) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) client.navigate(url);
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(url);
    })(),
  );
});

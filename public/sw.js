/*
 * The game's service worker. It exists so the game starts offline, and it must never trap anyone on an
 * old build: the page is fetched from the network first and the cache is only the fallback, hashed files
 * are served from the cache because their names change with their content, and a new build gets a new
 * cache while the old ones are deleted on activate. Any cache failure falls through to the network.
 * The two placeholders below are filled in by the build step in vite.config.ts.
 */

const BUILD_HASH = '__BUILD_HASH__';
const PRECACHE = '__PRECACHE_LIST__';
const CACHE_PREFIX = 'neta-brawls-';
const CACHE_NAME = CACHE_PREFIX + BUILD_HASH;
const ASSET_FOLDER = 'assets/';
const NETWORK_WAIT_MS = 4000;

const scopeUrl = new URL(self.registration.scope);
const shellUrl = new URL('./', scopeUrl).href;

/* Whether a response is whole and worth keeping. */
function isKeepable(response) {
  return response.ok && response.type === 'basic';
}

/* Puts a copy of a response in this build's cache; a failing cache is ignored. */
async function keep(key, response) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(key, response);
  } catch {
    /* A full or broken cache only costs the offline copy. */
  }
}

/*
 * Reads from this build's cache; a failing cache reads as empty. Vary is ignored because a host may
 * send Vary: Origin, and a script that is imported at run time carries a different Origin header than
 * the one the page's own script tag did, which would make a stored file look like a miss.
 */
async function recall(key, options) {
  try {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(key, { ...options, ignoreVary: true })) || null;
  } catch {
    return null;
  }
}

/* Resolves to null after a wait, so a slow network does not hold the page hostage. */
function pause(ms) {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms));
}

/* Network first, the cache as the fallback, waiting at most a few seconds for the network. */
async function networkFirst(request, key, options) {
  const network = fetch(request).then((response) => {
    if (isKeepable(response)) keep(key, response.clone());
    return response;
  });
  const settled = network.catch(() => null);
  const first = await Promise.race([settled, pause(NETWORK_WAIT_MS)]);
  if (first?.ok) return first;
  const cached = await recall(key, options);
  if (cached) return cached;
  return first || network;
}

/* Cache first, for files whose names carry a content hash. */
async function cacheFirst(request) {
  const cached = await recall(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (isKeepable(response)) keep(request, response.clone());
  return response;
}

/* Chooses how to answer one request; anything unexpected goes to the network. */
async function answer(request) {
  const url = new URL(request.url);
  if (request.mode === 'navigate') return networkFirst(request, shellUrl, { ignoreSearch: true });
  if (url.pathname.startsWith(scopeUrl.pathname + ASSET_FOLDER)) return cacheFirst(request);
  return networkFirst(request, request.url);
}

self.addEventListener('install', (event) => {
  const requests = PRECACHE.map(
    (path) => new Request(new URL(path, scopeUrl), { cache: 'reload' }),
  );
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(requests))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scopeUrl.origin || request.headers.has('range')) {
    return;
  }
  if (!url.pathname.startsWith(scopeUrl.pathname)) return;
  event.respondWith(answer(request).catch(() => fetch(request)));
});

/*
 * The game's service worker. It exists so the game starts offline, and it must never trap anyone on an
 * old or broken build: the page is fetched from the network first and the cache is only the fallback,
 * hashed files come from the cache only when this build listed them, and a new build gets a new cache
 * while the old ones are deleted on activate. Only a whole response of the right kind is ever stored
 * (a host's fallback page answering for a missing script is not), and any cache failure falls through
 * to the network. The three placeholders below are filled in by the build step in
 * scripts/serviceWorkerBuild.ts.
 */

const BUILD_HASH = '__BUILD_HASH__';
const PRECACHE = '__PRECACHE_LIST__';
const REQUIRED = '__REQUIRED_LIST__';
const CACHE_PREFIX = 'neta-brawls-';
const CACHE_NAME = CACHE_PREFIX + BUILD_HASH;
/* Fighter models load on demand and keep their names across builds, so they live in a cache of their own. */
const MODEL_CACHE = `${CACHE_PREFIX}models`;
const ASSET_FOLDER = 'assets/';
const MODEL_FOLDER = 'models/';
const NETWORK_WAIT_MS = 4000;
const HTML_TYPE = 'text/html';
const ASSET_REFERENCE = /assets\/[A-Za-z0-9._-]+/g;

const scopeUrl = new URL(self.registration.scope);
const shellUrl = new URL('./', scopeUrl).href;
const shellIndexPath = `${scopeUrl.pathname}index.html`;
const listed = new Set(PRECACHE.map((path) => new URL(path, scopeUrl).href));

/* A request address without its query or fragment, which is how files are listed. */
function bareAddress(url) {
  return url.origin + url.pathname;
}

/* Whether a path is the page itself: the scope root or its index.html. */
function isShellPath(pathname) {
  return pathname === scopeUrl.pathname || pathname === shellIndexPath;
}

/* Whether a response is whole: a plain success that was not reached through a redirect. */
function isWhole(response) {
  return response.ok && response.type === 'basic' && !response.redirected;
}

/*
 * Whether a response may be stored under an address. Only the page may be HTML; a host that answers a
 * missing script with its fallback page would otherwise get that page kept as the script.
 */
function isStorable(address, response) {
  const html = (response.headers.get('content-type') || '').includes(HTML_TYPE);
  return isWhole(response) && html === (address === shellUrl);
}

/* The hashed file names a page of HTML refers to. */
function assetReferences(text) {
  return text.match(ASSET_REFERENCE) || [];
}

/* Whether every file a page refers to is listed by this build, so the page belongs to it. */
function belongsToThisBuild(text) {
  return assetReferences(text).every((name) => listed.has(new URL(name, scopeUrl).href));
}

/* Puts a copy of a response in a cache, this build's unless named; a failing cache is ignored. */
async function keep(key, response, cacheName = CACHE_NAME) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(key, response);
  } catch {
    /* A full or broken cache only costs the offline copy. */
  }
}

/* Keeps a page the network sent only if it was built together with this worker's files. */
async function keepShell(response) {
  try {
    if (isStorable(shellUrl, response) && belongsToThisBuild(await response.clone().text())) {
      await keep(shellUrl, response);
    }
  } catch {
    /* An unreadable page is simply not kept. */
  }
}

/*
 * Reads from this build's cache; a failing cache reads as empty. Vary is ignored because a host may
 * send Vary: Origin, and a script that is imported at run time carries a different Origin header than
 * the one the page's own script tag did, which would make a stored file look like a miss.
 */
async function recall(key, options, cacheName = CACHE_NAME) {
  try {
    const cache = await caches.open(cacheName);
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
async function networkFirst(request, key, store, cacheName = CACHE_NAME) {
  const network = fetch(request).then((response) => {
    store(response.clone());
    return response;
  });
  const settled = network.catch(() => null);
  const first = await Promise.race([settled, pause(NETWORK_WAIT_MS)]);
  if (first?.type === 'opaqueredirect' || first?.ok) return first;
  const cached = await recall(key, undefined, cacheName);
  if (cached) return cached;
  return first || network;
}

/* The page: network first, kept only when it matches this build. */
function answerPage(request) {
  return networkFirst(request, shellUrl, keepShell);
}

/* A listed file that is not the page, such as the manifest or an icon. */
function answerFile(request, address) {
  return networkFirst(request, address, (response) => {
    if (isStorable(address, response)) keep(address, response);
  });
}

/*
 * A fighter model: network first, so a changed model shows up at once, and kept in the model cache, so
 * a match offline still finds every model played before, across builds.
 */
function answerModel(request, address) {
  return networkFirst(
    request,
    address,
    (response) => {
      if (isStorable(address, response)) keep(address, response, MODEL_CACHE);
    },
    MODEL_CACHE,
  );
}

/* A listed hashed file: cache first, and on a miss from the network, kept only if usable. */
async function answerAsset(request, address) {
  const cached = await recall(address);
  if (cached) return cached;
  const response = await fetch(request);
  if (isStorable(address, response)) keep(address, response.clone());
  return response;
}

/* Fetches every listed file into this build's cache; fails only if a required one is missing. */
async function precache() {
  const cache = await caches.open(CACHE_NAME);
  const results = await Promise.allSettled(
    PRECACHE.map(async (path) => {
      const address = new URL(path, scopeUrl).href;
      const response = await fetch(new Request(address, { cache: 'reload' }));
      if (!isStorable(address, response)) throw new Error(`unusable ${path}`);
      await cache.put(address, response);
    }),
  );
  const missing = REQUIRED.filter((path) => results[PRECACHE.indexOf(path)].status !== 'fulfilled');
  if (missing.length > 0) throw new Error(`required files missing: ${missing.join(', ')}`);
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (name) =>
                name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME && name !== MODEL_CACHE,
            )
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/* Chooses the answer for a request, or null to leave it entirely to the browser. */
function chooseAnswer(request) {
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scopeUrl.origin || request.headers.has('range')) {
    return null;
  }
  if (request.mode === 'navigate') return isShellPath(url.pathname) ? answerPage(request) : null;
  const address = bareAddress(url);
  if (url.pathname.startsWith(scopeUrl.pathname + MODEL_FOLDER)) {
    return answerModel(request, address);
  }
  if (!listed.has(address)) return null;
  const isAsset = url.pathname.startsWith(scopeUrl.pathname + ASSET_FOLDER);
  return isAsset ? answerAsset(request, address) : answerFile(request, address);
}

self.addEventListener('fetch', (event) => {
  const answer = chooseAnswer(event.request);
  if (answer !== null) event.respondWith(answer.catch(() => fetch(event.request)));
});

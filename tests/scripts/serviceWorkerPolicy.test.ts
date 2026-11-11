import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { fillTemplate } from '../../scripts/serviceWorkerBuild';

const SCOPE = 'https://game.test/';
const CACHE = 'neta-brawls-test';
const PRECACHE = ['./', 'manifest.webmanifest', 'assets/app-AAA.js', 'assets/extra-BBB.js'];
const REQUIRED = ['./', 'assets/app-AAA.js'];
const SHELL_HTML = '<script src="/assets/app-AAA.js"></script>';
const SETTLE_MS = 20;

interface WorkerEvent {
  waitUntil?(promise: Promise<unknown>): void;
  respondWith?(answer: Promise<Response>): void;
  request?: Request;
}
type Listener = (event: WorkerEvent) => void;
type Site = Record<string, { body: string; type: string } | undefined>;

/** Marks a response, and every clone of it, as a same-origin one, which Node's Response never does. */
function sameOrigin(response: Response): Response {
  Object.defineProperty(response, 'type', { value: 'basic' });
  const clone = response.clone.bind(response);
  response.clone = () => sameOrigin(clone());
  return response;
}

/** Loads the real worker into a sandbox with an in-memory cache and a scripted host. */
function loadWorker(site: Site) {
  const stores = new Map<string, Map<string, Response>>();
  const listeners = new Map<string, Listener>();
  const keyOf = (key: string | Request): string => (typeof key === 'string' ? key : key.url);
  const caches = {
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        put: async (key: string | Request, response: Response) => {
          store.set(keyOf(key), response);
        },
        match: async (key: string | Request) => store.get(keyOf(key))?.clone(),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const host = async (input: string | Request): Promise<Response> => {
    const entry = site[new URL(keyOf(input)).pathname];
    if (entry === undefined) return sameOrigin(new Response('', { status: 404 }));
    return sameOrigin(
      new Response(entry.body, { status: 200, headers: { 'content-type': entry.type } }),
    );
  };
  const source = fillTemplate(readFileSync('public/sw.js', 'utf8'), 'test', PRECACHE, REQUIRED);
  const sandbox = {
    self: {
      registration: { scope: SCOPE },
      addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
    },
    caches,
    fetch: host,
    Request,
    Response,
    URL,
    Set,
    Promise,
    setTimeout,
  };
  runInContext(source, createContext(sandbox));
  return { stores, listeners };
}

/** Runs the install event and returns whether it succeeded. */
async function install(listeners: Map<string, Listener>): Promise<boolean> {
  let pending: Promise<unknown> = Promise.resolve();
  listeners.get('install')?.({
    waitUntil: (promise) => {
      pending = promise;
    },
  });
  return pending.then(
    () => true,
    () => false,
  );
}

/** Sends a fetch event; returns the answer, or null when the worker left it to the browser. */
async function ask(
  listeners: Map<string, Listener>,
  url: string,
  mode = 'no-cors',
): Promise<Response | null> {
  let answer: Promise<Response> | null = null;
  const request = Object.defineProperty(new Request(url), 'mode', { value: mode });
  listeners.get('fetch')?.({
    request,
    respondWith: (promise) => {
      answer = promise;
    },
  });
  return answer === null ? null : await answer;
}

const GOOD: Site = {
  '/': { body: SHELL_HTML, type: 'text/html' },
  '/manifest.webmanifest': { body: '{}', type: 'application/manifest+json' },
  '/assets/app-AAA.js': { body: 'app', type: 'text/javascript' },
  '/assets/extra-BBB.js': { body: 'extra', type: 'text/javascript' },
};
const FALLBACK_PAGE = { body: SHELL_HTML, type: 'text/html' };

describe('the worker install', () => {
  it('stores every file of a healthy build', async () => {
    const { listeners, stores } = loadWorker(GOOD);
    expect(await install(listeners)).toBe(true);
    expect(stores.get(CACHE)?.size).toBe(PRECACHE.length);
  });

  it('survives a missing optional file but not a missing required one', async () => {
    const noExtra = loadWorker({ ...GOOD, '/assets/extra-BBB.js': undefined });
    expect(await install(noExtra.listeners)).toBe(true);
    expect(noExtra.stores.get(CACHE)?.size).toBe(PRECACHE.length - 1);
    const noApp = loadWorker({ ...GOOD, '/assets/app-AAA.js': undefined });
    expect(await install(noApp.listeners)).toBe(false);
  });

  it('refuses a fallback page that a host sends for a script', async () => {
    const optional = loadWorker({ ...GOOD, '/assets/extra-BBB.js': FALLBACK_PAGE });
    expect(await install(optional.listeners)).toBe(true);
    expect(optional.stores.get(CACHE)?.has(`${SCOPE}assets/extra-BBB.js`)).toBe(false);
    const required = loadWorker({ ...GOOD, '/assets/app-AAA.js': FALLBACK_PAGE });
    expect(await install(required.listeners)).toBe(false);
  });
});

describe('the worker fetch answers', () => {
  it('leaves unlisted files, other sites and other pages to the browser', async () => {
    const { listeners } = loadWorker(GOOD);
    await install(listeners);
    expect(await ask(listeners, `${SCOPE}assets/unknown-ZZZ.js`)).toBeNull();
    expect(await ask(listeners, 'https://elsewhere.test/assets/app-AAA.js')).toBeNull();
    expect(await ask(listeners, `${SCOPE}other/page`, 'navigate')).toBeNull();
  });

  it('serves a listed asset from the cache', async () => {
    const { listeners } = loadWorker(GOOD);
    await install(listeners);
    expect(await (await ask(listeners, `${SCOPE}assets/app-AAA.js`))?.text()).toBe('app');
  });

  it('never stores a fallback page for a listed asset that was missing at install', async () => {
    const site: Site = { ...GOOD, '/assets/extra-BBB.js': undefined };
    const { listeners, stores } = loadWorker(site);
    await install(listeners);
    site['/assets/extra-BBB.js'] = FALLBACK_PAGE;
    await ask(listeners, `${SCOPE}assets/extra-BBB.js`);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(stores.get(CACHE)?.has(`${SCOPE}assets/extra-BBB.js`)).toBe(false);
  });

  it('does not replace the stored page with one from another build', async () => {
    const site: Site = { ...GOOD };
    const { listeners, stores } = loadWorker(site);
    await install(listeners);
    const newer = '<script src="/assets/app-NEW.js"></script>';
    site['/'] = { body: newer, type: 'text/html' };
    const answer = await ask(listeners, SCOPE, 'navigate');
    expect(await answer?.text()).toBe(newer);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(await stores.get(CACHE)?.get(SCOPE)?.text()).toBe(SHELL_HTML);
  });

  it('replaces the stored page with a fresh one of the same build', async () => {
    const site: Site = { ...GOOD };
    const { listeners, stores } = loadWorker(site);
    await install(listeners);
    const same = `${SHELL_HTML}<p>edited</p>`;
    site['/'] = { body: same, type: 'text/html' };
    await ask(listeners, SCOPE, 'navigate');
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(await stores.get(CACHE)?.get(SCOPE)?.text()).toBe(same);
  });
});

describe('the worker and fighter models', () => {
  const MODEL_URL = `${SCOPE}models/mody.glb`;
  const MODEL_CACHE = 'neta-brawls-models';
  const withModel = (): Site => ({
    ...GOOD,
    '/models/mody.glb': { body: 'model', type: 'model/gltf-binary' },
  });

  it('fetches a model from the network and keeps it in the model cache', async () => {
    const { listeners, stores } = loadWorker(withModel());
    await install(listeners);
    expect(await (await ask(listeners, MODEL_URL))?.text()).toBe('model');
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(stores.get(MODEL_CACHE)?.has(MODEL_URL)).toBe(true);
  });

  it('serves a kept model when the network fails', async () => {
    const site = withModel();
    const { listeners } = loadWorker(site);
    await install(listeners);
    await ask(listeners, MODEL_URL);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    site['/models/mody.glb'] = undefined;
    expect(await (await ask(listeners, MODEL_URL))?.text()).toBe('model');
  });

  it('never keeps a fallback page for a missing model', async () => {
    const site: Site = { ...GOOD, '/models/mody.glb': FALLBACK_PAGE };
    const { listeners, stores } = loadWorker(site);
    await install(listeners);
    await ask(listeners, MODEL_URL);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    expect(stores.get(MODEL_CACHE)?.has(MODEL_URL) ?? false).toBe(false);
  });

  it('keeps the model cache when a new build takes over, and drops old builds', async () => {
    const { listeners, stores } = loadWorker(withModel());
    await install(listeners);
    await ask(listeners, MODEL_URL);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    stores.set('neta-brawls-oldbuild', new Map());
    let pending: Promise<unknown> = Promise.resolve();
    listeners.get('activate')?.({
      waitUntil: (promise) => {
        pending = promise;
      },
    });
    await pending;
    expect(stores.has('neta-brawls-oldbuild')).toBe(false);
    expect(stores.get(MODEL_CACHE)?.has(MODEL_URL)).toBe(true);
  });
});

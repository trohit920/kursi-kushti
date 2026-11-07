import { describe, expect, it } from 'vitest';
import {
  registerWorker,
  startWorker,
  type WorkerHost,
  type WorkerScope,
} from '../../src/app/registerSw';

/** Runs registration against a host and returns every status reported. */
async function statuses(host: WorkerHost): Promise<string[]> {
  const seen: string[] = [];
  await registerWorker(host, '/play/', (status) => seen.push(status));
  return seen;
}

describe('registerWorker', () => {
  it('registers the worker file under the base with no HTTP caching of the script', async () => {
    const calls: Array<[string, { scope: string; updateViaCache: string }]> = [];
    const host: WorkerHost = {
      serviceWorker: {
        register: async (url, options) => {
          calls.push([url, options]);
        },
      },
    };
    expect(await statuses(host)).toEqual(['registered']);
    expect(calls).toEqual([['/play/sw.js', { scope: '/play/', updateViaCache: 'none' }]]);
  });

  it('says so when the browser has no service workers', async () => {
    expect(await statuses({})).toEqual(['not supported by this browser']);
  });

  it('turns a refused registration into a status instead of an error', async () => {
    const host: WorkerHost = {
      serviceWorker: {
        register: async () => {
          throw new DOMException('blocked', 'SecurityError');
        },
      },
    };
    expect(await statuses(host)).toEqual(['failed (SecurityError)']);
  });
});

/** A scope whose page is in a given load state, recording registrations and load listeners. */
function fakeScope(readyState: string, controlled: boolean) {
  const registered: string[] = [];
  const loadListeners: Array<() => void> = [];
  const scope: WorkerScope = {
    navigator: {
      serviceWorker: {
        controller: controlled ? {} : undefined,
        register: async (url: string) => {
          registered.push(url);
        },
      },
    },
    document: { readyState },
    addEventListener: (_type, listener) => {
      loadListeners.push(listener);
    },
  };
  return { scope, registered, loadListeners };
}

/** Starts the worker and returns the panel line it provides, read at the time of asking. */
function panelLine(options: Parameters<typeof startWorker>[0]): () => string {
  let read = () => '';
  startWorker({
    ...options,
    provide: (_key, reader) => {
      read = reader;
    },
  });
  return () => read();
}

describe('startWorker', () => {
  it('registers nothing in development and says so', () => {
    const { scope, registered, loadListeners } = fakeScope('complete', false);
    const line = panelLine({ scope, production: false, base: '/' });
    expect(registered).toEqual([]);
    expect(loadListeners).toEqual([]);
    expect(line()).toBe('off in development, not yet controlling');
  });

  it('registers at once when the page has already loaded', async () => {
    const { scope, registered } = fakeScope('complete', true);
    const line = panelLine({ scope, production: true, base: '/' });
    await Promise.resolve();
    await Promise.resolve();
    expect(registered).toEqual(['/sw.js']);
    expect(line()).toBe('registered, controlling this page');
  });

  it('waits for the load event while the page is still loading', async () => {
    const { scope, registered, loadListeners } = fakeScope('loading', false);
    const line = panelLine({ scope, production: true, base: '/' });
    expect(registered).toEqual([]);
    expect(line()).toBe('registering, not yet controlling');
    loadListeners[0]?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(registered).toEqual(['/sw.js']);
  });
});

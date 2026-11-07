import { describe, expect, it } from 'vitest';
import { registerWorker, type WorkerHost } from '../../src/app/registerSw';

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

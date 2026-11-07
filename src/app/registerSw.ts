/**
 * Registers the offline service worker in production builds only. A failure is never shown to the
 * player: the status goes to the boot diagnostic panel (?diag=1), and the game plays without the cache.
 */

import { provideFact } from '../bootReport';

/** Where the worker file sits, relative to the site root. */
const WORKER_FILE = 'sw.js';
const OFF_IN_DEVELOPMENT = 'off in development';
const NOT_SUPPORTED = 'not supported by this browser';
const PENDING = 'registering';
const REGISTERED = 'registered';

/** The slice of the browser's service worker container that registration needs. */
export interface WorkerHost {
  serviceWorker?: {
    register(url: string, options: { scope: string; updateViaCache: 'none' }): Promise<unknown>;
  };
}

/** Registers the worker and reports a plain status; it never throws and never rejects. */
export async function registerWorker(
  host: WorkerHost,
  base: string,
  report: (status: string) => void,
): Promise<void> {
  if (host.serviceWorker === undefined) {
    report(NOT_SUPPORTED);
    return;
  }
  try {
    await host.serviceWorker.register(`${base}${WORKER_FILE}`, {
      scope: base,
      updateViaCache: 'none',
    });
    report(REGISTERED);
  } catch (error) {
    report(`failed (${error instanceof Error ? error.name : 'unknown'})`);
  }
}

/** Starts registration once the page has loaded, so it never competes with the game's own files. */
export function startWorker(): void {
  let status = import.meta.env.PROD ? PENDING : OFF_IN_DEVELOPMENT;
  provideFact('Offline cache', () => {
    const controlled = navigator.serviceWorker?.controller
      ? 'controlling this page'
      : 'not yet controlling';
    return `${status}, ${controlled}`;
  });
  if (!import.meta.env.PROD) return;
  const begin = (): void => {
    void registerWorker(navigator, import.meta.env.BASE_URL, (next) => {
      status = next;
    });
  };
  if (document.readyState === 'complete') begin();
  else window.addEventListener('load', begin, { once: true });
}

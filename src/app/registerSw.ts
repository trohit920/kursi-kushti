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

/** The parts of the page's global scope that starting the worker uses; a test hands in a plain one. */
export interface WorkerScope {
  navigator: WorkerHost & { serviceWorker?: { controller?: unknown } };
  document: { readyState: string };
  addEventListener(type: 'load', listener: () => void, options: { once: true }): void;
}

/** Where startWorker's facts and settings come from; the defaults are the real page and build. */
export interface StartOptions {
  scope?: WorkerScope;
  production?: boolean;
  base?: string;
  provide?: (key: string, read: () => string) => void;
}

/**
 * Starts registration once the page has loaded, so it never competes with the game's own files, and
 * adds an "Offline cache" line to the diagnostic panel. In development it only says it is off.
 */
export function startWorker(options: StartOptions = {}): void {
  const scope = options.scope ?? (globalThis as unknown as WorkerScope);
  const production = options.production ?? import.meta.env.PROD;
  const base = options.base ?? import.meta.env.BASE_URL;
  const provide = options.provide ?? provideFact;
  let status = production ? PENDING : OFF_IN_DEVELOPMENT;
  provide('Offline cache', () => {
    const controlled = scope.navigator.serviceWorker?.controller
      ? 'controlling this page'
      : 'not yet controlling';
    return `${status}, ${controlled}`;
  });
  if (!production) return;
  /** Registers the worker and keeps its status for the panel. */
  const begin = (): void => {
    void registerWorker(scope.navigator, base, (next) => {
      status = next;
    });
  };
  if (scope.document.readyState === 'complete') begin();
  else scope.addEventListener('load', begin, { once: true });
}

/**
 * Quiet moments from the browser, for work that must never get in the way of input or of the first
 * paint. Browsers without an idle callback get a short timer instead.
 */

import type { SliceHost } from './workSlices';

/** An idle turn comes this soon at worst, in ms. */
const IDLE_TIMEOUT_MS = 200;
const NO_IDLE_CALLBACK_DELAY_MS = 16;
/** Longest wait for the browser to report the first paint, in ms. */
const FIRST_PAINT_WAIT_MS = 1500;
const FIRST_PAINT_ENTRY = 'first-contentful-paint';

/** Runs a job when the browser has nothing better to do. */
export const idleHost: SliceHost = {
  now: () => performance.now(),
  nextTurn: (callback) => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(callback, { timeout: IDLE_TIMEOUT_MS });
    } else {
      setTimeout(callback, NO_IDLE_CALLBACK_DELAY_MS);
    }
  },
};

/** Resolves at the next idle turn. */
export function nextIdleTurn(): Promise<void> {
  return new Promise((resolve) => idleHost.nextTurn(resolve));
}

/** Resolves once the first content is on screen, or the wait runs out where that is not reported. */
export function afterFirstPaint(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, FIRST_PAINT_WAIT_MS);
    const observer = new PerformanceObserver((list) => {
      if (!list.getEntriesByName(FIRST_PAINT_ENTRY).length) return;
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    });
    observer.observe({ type: 'paint', buffered: true });
  });
}

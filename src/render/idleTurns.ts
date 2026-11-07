/**
 * Quiet moments from the browser, for work that must never get in the way of input or of the first
 * paint. Browsers without an idle callback get a short timer instead.
 */

/** An idle turn comes this soon at worst, in ms. */
const IDLE_TIMEOUT_MS = 200;
const NO_IDLE_CALLBACK_DELAY_MS = 16;
/** Longest wait for the browser to report the first paint, in ms. */
const FIRST_PAINT_WAIT_MS = 1500;
const FIRST_PAINT_ENTRY = 'first-contentful-paint';

/** Resolves at the next moment the browser has nothing better to do. */
export function nextIdleTurn(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => resolve(), { timeout: IDLE_TIMEOUT_MS });
    } else {
      setTimeout(resolve, NO_IDLE_CALLBACK_DELAY_MS);
    }
  });
}

/** Resolves once the first content is on screen, or the wait runs out where that is not reported. */
export function afterFirstPaint(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, FIRST_PAINT_WAIT_MS);
    if (typeof PerformanceObserver !== 'function') return;
    const observer = new PerformanceObserver((list) => {
      if (!list.getEntriesByName(FIRST_PAINT_ENTRY).length) return;
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    });
    observer.observe({ type: 'paint', buffered: true });
  });
}

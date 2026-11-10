/**
 * Opens the game in Chromium on the real GPU (ANGLE D3D11, high-performance adapter) with virtual time
 * and a seeded Math.random injected before the game's own scripts. Each clip gets a fresh context, so
 * no save data, service worker or state leaks from one clip into the next.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Project-local browser download folder, used unless PLAYWRIGHT_BROWSERS_PATH is set. */
const DEFAULT_BROWSERS = join(HERE, '..', '..', '.pw-browsers');
const GPU_ARGS = [
  '--use-angle=d3d11',
  '--enable-gpu',
  '--ignore-gpu-blocklist',
  '--force_high_performance_gpu',
  '--mute-audio',
  '--autoplay-policy=no-user-gesture-required',
];
const HOOK_TIMEOUT_MS = 60000;

/** Raised when playwright-core cannot be found. */
export class PlaywrightMissingError extends Error {
  constructor() {
    super(
      'playwright-core not found. Install it in video/ (npm install --no-save playwright-core) or set PLAYWRIGHT_CORE to its folder.',
    );
    this.name = 'PlaywrightMissingError';
  }
}

/** Loads playwright-core from PLAYWRIGHT_CORE, else from this project's node_modules. */
export function loadChromium() {
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= DEFAULT_BROWSERS;
  const require = createRequire(import.meta.url);
  try {
    return require(process.env.PLAYWRIGHT_CORE ?? 'playwright-core').chromium;
  } catch (error) {
    if (error?.code === 'MODULE_NOT_FOUND') throw new PlaywrightMissingError();
    throw error;
  }
}

/** A Math.random replacement with a fixed seed (mulberry32), as page source. */
function seededRandomSource(seed) {
  return `(() => {
    let state = ${seed >>> 0};
    Math.random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    let cryptoState = ${(seed ^ 0x5bd1e995) >>> 0};
    const realFill = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (array) => {
      if (!(array instanceof Uint32Array)) return realFill(array);
      for (let i = 0; i < array.length; i++) {
        cryptoState = (Math.imul(cryptoState, 1664525) + 1013904223) >>> 0;
        array[i] = cryptoState;
      }
      return array;
    };
  })();`;
}

/** Launches Chromium once for the whole run. */
export async function launchBrowser() {
  const chromium = loadChromium();
  return chromium.launch({
    headless: true,
    // Unset means Playwright's own downloaded Chromium; CHROMIUM_EXE picks another build.
    executablePath: process.env.CHROMIUM_EXE,
    args: GPU_ARGS,
  });
}

/**
 * Opens a page at url in a fresh context. view: { width, height, scale, mobile }. Waits until the
 * game's hooks exist, then returns { context, page }. extraInitScripts run before the game loads.
 */
export async function openGame(browser, url, view, seed, extraInitScripts = []) {
  const context = await browser.newContext({
    viewport: { width: view.width, height: view.height },
    deviceScaleFactor: view.scale,
    isMobile: view.mobile === true,
    hasTouch: view.mobile === true,
    serviceWorkers: 'block',
    reducedMotion: 'no-preference',
  });
  await context.addInitScript({ content: seededRandomSource(seed) });
  await context.addInitScript({ content: readFileSync(join(HERE, 'virtualTime.js'), 'utf8') });
  for (const content of extraInitScripts) await context.addInitScript({ content });
  const page = await context.newPage();
  page.on('pageerror', (error) => console.error(`  page error: ${error.message}`));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__neta !== undefined, null, { timeout: HOOK_TIMEOUT_MS });
  return { context, page };
}

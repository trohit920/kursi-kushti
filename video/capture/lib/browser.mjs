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
const DEFAULT_PLAYWRIGHT =
  'C:/Users/neo78/AppData/Local/npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright-core';
const DEFAULT_BROWSERS = 'D:/poc/pw-browsers';
/** Full Chromium in new-headless mode; set CHROMIUM_EXE to use another build. */
const DEFAULT_CHROMIUM = 'D:/poc/pw-browsers/chromium-1252/chrome-win64/chrome.exe';
const GPU_ARGS = [
  '--use-angle=d3d11',
  '--enable-gpu',
  '--ignore-gpu-blocklist',
  '--force_high_performance_gpu',
  '--mute-audio',
  '--autoplay-policy=no-user-gesture-required',
];
const HOOK_TIMEOUT_MS = 60000;

/** Loads playwright-core from PLAYWRIGHT_CORE or the shared npx cache. */
export function loadChromium() {
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= DEFAULT_BROWSERS;
  const require = createRequire(import.meta.url);
  return require(process.env.PLAYWRIGHT_CORE ?? DEFAULT_PLAYWRIGHT).chromium;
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
    executablePath: process.env.CHROMIUM_EXE ?? DEFAULT_CHROMIUM,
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

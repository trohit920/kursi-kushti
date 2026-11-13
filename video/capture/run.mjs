/**
 * Captures the intro video's gameplay shots from a hooks-enabled build of the game, as 30 fps JPEG
 * sequences in capture/frames/<clip>/ plus capture/log.json. Usage: node capture/run.mjs [clip ...]
 * (no clip means all). The game is built read-only into .tmp/game-dist unless --no-build is given.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, openGame } from './lib/browser.mjs';
import { FPS } from './lib/frames.mjs';
import { unlockedSaveSource } from './lib/menu.mjs';
import { serveFolder } from './lib/server.mjs';
import { SHOTS } from './shots/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const VIDEO_ROOT = resolve(HERE, '..');
const GAME_ROOT = resolve(VIDEO_ROOT, '..');
const DIST = join(VIDEO_ROOT, '.tmp', 'game-dist');
const FRAMES = join(HERE, 'frames');
const LOG_PATH = join(HERE, 'log.json');
/** Spare local port for the build; 4300-4310 are taken on the owner's machine. */
const PORT = Number(process.env.CAPTURE_PORT ?? 4417);
const DESKTOP_VIEW = { width: 1920, height: 1080, scale: 2 };
/** The six featured fighters; each must be drawn from its 3D model in every clip it appears in. */
const MODELLED = ['mody', 'rahool', 'shaw', 'kejri', 'akhil', 'maya'];
/** The game's warnings when a fighter falls back to its built figure (src/render/avatarLoader.ts, fighterRigs.ts). */
const FALLBACK_WARNING = /built figure stands in/;

/** Raised when a featured fighter's 3D model did not load, so the clip would show the old figure. */
class ModelMissingError extends Error {
  constructor(clip, ids) {
    super(`${clip}: the 3D model of ${ids.join(', ')} did not load`);
    this.name = 'ModelMissingError';
  }
}

/**
 * Loads the clip's models on real time before any menu or match, so the select screen and the match
 * both find them already there. Returns a check that throws if the game fell back to a built figure.
 */
async function loadModels(page, shot) {
  const ids = [...new Set([...(shot.featured ?? []), ...(shot.pair ?? [])])];
  const arrived = await page.evaluate((list) => window.__neta.loadModels(list), ids);
  const missing = ids.filter((id, i) => MODELLED.includes(id) && !arrived[i]);
  if (missing.length > 0) throw new ModelMissingError(shot.name, missing);
  console.log(`${shot.name}: models ${ids.map((id, i) => `${id}=${arrived[i] ? 'yes' : 'no'}`).join(' ')}`);
  const fallbacks = [];
  page.on('console', (message) => {
    if (FALLBACK_WARNING.test(message.text())) fallbacks.push(message.text());
  });
  return () => {
    if (fallbacks.length > 0) throw new ModelMissingError(shot.name, fallbacks);
  };
}

/** Builds the game with the test hooks and the event log on, into a folder outside its source. */
function buildGame() {
  console.log('building game into', DIST);
  execSync(`npx vite build --mode development --outDir "${DIST}" --emptyOutDir`, {
    cwd: GAME_ROOT,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, NODE_ENV: 'development', VITE_NETA_HOOKS: '1' },
  });
}

/** Reads the existing log so a partial rerun keeps the other clips. */
function readLog() {
  if (!existsSync(LOG_PATH)) return { fps: FPS, clips: {} };
  return JSON.parse(readFileSync(LOG_PATH, 'utf8'));
}

/** Captures one shot in its own browser context and returns its log entry. */
async function captureShot(browser, url, shot) {
  const view = shot.view ?? DESKTOP_VIEW;
  const { context, page } = await openGame(browser, url, view, shot.seed, [unlockedSaveSource()]);
  const started = Date.now();
  try {
    const dir = join(FRAMES, shot.name);
    const checkModels = await loadModels(page, shot);
    const { records, summary } = await shot.run(page, dir);
    checkModels();
    const seconds = ((Date.now() - started) / 1000).toFixed(0);
    console.log(`${shot.name}: ${records.length} frames in ${seconds} s`);
    return {
      clip: shot.name,
      arena: shot.arena ?? null,
      featured: shot.featured ?? shot.pair ?? [],
      seed: shot.seed,
      viewport: { width: view.width, height: view.height, deviceScaleFactor: view.scale },
      image: { width: view.width * view.scale, height: view.height * view.scale },
      frameCount: records.length,
      summary,
      frames: records,
    };
  } finally {
    await context.close();
  }
}

/** Entry point. */
async function main() {
  const args = process.argv.slice(2);
  const wanted = args.filter((arg) => !arg.startsWith('--'));
  const unknown = wanted.filter((name) => !SHOTS.some((shot) => shot.name === name));
  if (unknown.length > 0) throw new Error(`Unknown clip(s): ${unknown.join(', ')}`);
  const shots = wanted.length === 0 ? SHOTS : SHOTS.filter((shot) => wanted.includes(shot.name));
  if (!args.includes('--no-build') || !existsSync(join(DIST, 'index.html'))) buildGame();
  const server = await serveFolder(DIST, PORT);
  const browser = await launchBrowser();
  const log = readLog();
  try {
    for (const shot of shots) {
      log.clips[shot.name] = await captureShot(browser, server.url, shot);
      writeFileSync(LOG_PATH, `${JSON.stringify(log, null, 1)}\n`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

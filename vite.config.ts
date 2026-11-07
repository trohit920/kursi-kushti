import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Three.js goes in its own chunk, cached apart from the game. It is about 560 kB minified and cannot be
 * split further, so the size warning starts above that; every other chunk stays well under it.
 */
const VENDOR_CHUNK_LIMIT_KB = 600;

/**
 * The oldest browsers with WebGL 2 that the game promises to load in. Without this the default keeps
 * class static blocks in the Three.js chunk, which iOS below 16.4 cannot parse. Checked after every build
 * by scripts/checkChunks.mjs.
 */
const OLDEST_BROWSERS = ['es2020', 'safari15', 'chrome88', 'edge88', 'firefox84'];

/** Unhashed files the worker keeps beside the page and the hashed assets; the cache name covers them. */
const STATIC_FILES = [
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];
const BUILD_HASH_CHARS = 12;
const HASH_PLACEHOLDER = "'__BUILD_HASH__'";
const LIST_PLACEHOLDER = "'__PRECACHE_LIST__'";

/** Raised when public/sw.js lacks a placeholder the build step fills in. */
class WorkerTemplateError extends Error {
  constructor(placeholder: string) {
    super(`public/sw.js has no ${placeholder}`);
    this.name = 'WorkerTemplateError';
  }
}

/** Every built file the worker keeps, as paths from the site root, with the shell first. */
function precachePaths(outDir: string): string[] {
  const hashed = readdirSync(join(outDir, 'assets')).filter((name) => !name.endsWith('.map'));
  return ['./', ...STATIC_FILES, ...hashed.map((name) => `assets/${name}`)];
}

/** A short hash of the whole built shell and the worker's own code, so a new build gets a new cache name. */
function buildHash(outDir: string, paths: string[], template: string): string {
  const hash = createHash('sha256').update(template);
  for (const path of paths) {
    hash.update(path);
    if (path !== './') hash.update(readFileSync(join(outDir, path)));
  }
  hash.update(readFileSync(join(outDir, 'index.html')));
  return hash.digest('hex').slice(0, BUILD_HASH_CHARS);
}

/** After a build, writes dist/sw.js from public/sw.js with this build's hash and file list filled in. */
function serviceWorkerPlugin(): Plugin {
  return {
    name: 'neta-service-worker',
    apply: 'build',
    writeBundle(options) {
      const outDir = options.dir ?? 'dist';
      const paths = precachePaths(outDir);
      let source = readFileSync('public/sw.js', 'utf8');
      for (const placeholder of [HASH_PLACEHOLDER, LIST_PLACEHOLDER]) {
        if (!source.includes(placeholder)) throw new WorkerTemplateError(placeholder);
      }
      source = source
        .replace(HASH_PLACEHOLDER, () => `'${buildHash(outDir, paths, source)}'`)
        .replace(LIST_PLACEHOLDER, () => JSON.stringify(paths));
      writeFileSync(join(outDir, 'sw.js'), source);
    },
  };
}

export default defineConfig({
  plugins: [serviceWorkerPlugin()],
  build: {
    target: OLDEST_BROWSERS,
    chunkSizeWarningLimit: VENDOR_CHUNK_LIMIT_KB,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});

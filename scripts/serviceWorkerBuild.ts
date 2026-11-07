/**
 * The build step that finishes the service worker. After a build it lists every built file, hashes them
 * with the worker's own code, and writes dist/sw.js from public/sw.js with that hash, the file list and
 * the short list of files the worker cannot work without.
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Unhashed files the worker keeps beside the page and the hashed assets; the cache name covers them. */
export const STATIC_FILES: readonly string[] = [
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];
/** The page, as the worker lists it: the scope root. */
export const SHELL_PATH = './';
const ASSET_FOLDER = 'assets';
const BUILD_HASH_CHARS = 12;
const HASH_PLACEHOLDER = "'__BUILD_HASH__'";
const LIST_PLACEHOLDER = "'__PRECACHE_LIST__'";
const REQUIRED_PLACEHOLDER = "'__REQUIRED_LIST__'";
const ASSET_REFERENCE = /assets\/[A-Za-z0-9._-]+/g;
const TEMPLATE_PATH = 'public/sw.js';
const DEFAULT_OUT_DIR = 'dist';

/** Raised when public/sw.js lacks a placeholder the build step fills in. */
export class WorkerTemplateError extends Error {
  constructor(placeholder: string) {
    super(`public/sw.js has no ${placeholder}`);
    this.name = 'WorkerTemplateError';
  }
}

/** Every file under a folder, as paths relative to a root, at any depth, without source maps. */
function filesUnder(root: string, folder: string): string[] {
  return readdirSync(join(root, folder)).flatMap((name) => {
    const path = `${folder}/${name}`;
    if (statSync(join(root, path)).isDirectory()) return filesUnder(root, path);
    return name.endsWith('.map') ? [] : [path];
  });
}

/** Every built file the worker keeps, as paths from the site root, with the page first. */
export function precachePaths(outDir: string): string[] {
  return [SHELL_PATH, ...STATIC_FILES, ...filesUnder(outDir, ASSET_FOLDER).sort()];
}

/** The files without which the game cannot start: the page and every file its HTML refers to. */
export function requiredPaths(outDir: string): string[] {
  const html = readFileSync(join(outDir, 'index.html'), 'utf8');
  return [SHELL_PATH, ...new Set(html.match(ASSET_REFERENCE) ?? [])];
}

/** A short hash of the whole built shell and the worker's own code, so a new build gets a new cache name. */
export function buildHash(outDir: string, paths: readonly string[], template: string): string {
  const hash = createHash('sha256').update(template);
  for (const path of paths) {
    hash.update(path);
    if (path !== SHELL_PATH) hash.update(readFileSync(join(outDir, path)));
  }
  hash.update(readFileSync(join(outDir, 'index.html')));
  return hash.digest('hex').slice(0, BUILD_HASH_CHARS);
}

/** Fills the three placeholders of the worker template. */
export function fillTemplate(
  template: string,
  hash: string,
  precache: readonly string[],
  required: readonly string[],
): string {
  for (const placeholder of [HASH_PLACEHOLDER, LIST_PLACEHOLDER, REQUIRED_PLACEHOLDER]) {
    if (!template.includes(placeholder)) throw new WorkerTemplateError(placeholder);
  }
  return template
    .replace(HASH_PLACEHOLDER, () => `'${hash}'`)
    .replace(LIST_PLACEHOLDER, () => JSON.stringify(precache))
    .replace(REQUIRED_PLACEHOLDER, () => JSON.stringify(required));
}

/** Writes dist/sw.js for a finished build in a folder; returns the cache hash it used. */
export function writeServiceWorker(outDir: string, templatePath = TEMPLATE_PATH): string {
  const template = readFileSync(templatePath, 'utf8');
  const paths = precachePaths(outDir);
  const hash = buildHash(outDir, paths, template);
  writeFileSync(join(outDir, 'sw.js'), fillTemplate(template, hash, paths, requiredPaths(outDir)));
  return hash;
}

/** The Vite plugin that runs the step after every build. */
export function serviceWorkerPlugin(): Plugin {
  return {
    name: 'neta-service-worker',
    apply: 'build',
    writeBundle(options) {
      writeServiceWorker(options.dir ?? DEFAULT_OUT_DIR);
    },
  };
}

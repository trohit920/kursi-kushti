import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildHash,
  fillTemplate,
  precachePaths,
  requiredPaths,
  WorkerTemplateError,
  writeServiceWorker,
} from '../../scripts/serviceWorkerBuild';

const TEMPLATE =
  "const BUILD_HASH = '__BUILD_HASH__';\nconst PRECACHE = '__PRECACHE_LIST__';\nconst REQUIRED = '__REQUIRED_LIST__';\n";

/** Writes a small built site into a fresh folder and returns it. */
function builtSite(indexBody = '<script src="/assets/app-AAA.js"></script>'): string {
  const dir = mkdtempSync(join(tmpdir(), 'neta-sw-'));
  for (const folder of ['assets/deep', 'icons']) mkdirSync(join(dir, folder), { recursive: true });
  writeFileSync(join(dir, 'index.html'), indexBody);
  writeFileSync(join(dir, 'manifest.webmanifest'), '{}');
  for (const icon of ['icon-192', 'icon-512', 'apple-touch-icon']) {
    writeFileSync(join(dir, `icons/${icon}.png`), icon);
  }
  writeFileSync(join(dir, 'assets/app-AAA.js'), 'a');
  writeFileSync(join(dir, 'assets/deep/inner-BBB.js'), 'b');
  writeFileSync(join(dir, 'assets/app-AAA.js.map'), 'map');
  return dir;
}

describe('precachePaths and requiredPaths', () => {
  it('lists the page, the static files and every asset at any depth, without source maps', () => {
    expect(precachePaths(builtSite())).toEqual([
      './',
      'manifest.webmanifest',
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/apple-touch-icon.png',
      'assets/app-AAA.js',
      'assets/deep/inner-BBB.js',
    ]);
  });

  it('requires only the page and what its HTML refers to', () => {
    expect(requiredPaths(builtSite())).toEqual(['./', 'assets/app-AAA.js']);
  });
});

describe('buildHash', () => {
  it('is stable for the same build and changes with a file, the page or the worker code', () => {
    const dir = builtSite();
    const paths = precachePaths(dir);
    const base = buildHash(dir, paths, TEMPLATE);
    expect(buildHash(dir, paths, TEMPLATE)).toBe(base);
    expect(base).toMatch(/^[0-9a-f]{12}$/);
    expect(buildHash(dir, paths, `${TEMPLATE}//`)).not.toBe(base);
    writeFileSync(join(dir, 'assets/deep/inner-BBB.js'), 'changed');
    expect(buildHash(dir, paths, TEMPLATE)).not.toBe(base);
    const other = builtSite('<script src="/assets/app-AAA.js"></script><p>new</p>');
    expect(buildHash(other, precachePaths(other), TEMPLATE)).not.toBe(base);
  });
});

describe('fillTemplate and writeServiceWorker', () => {
  it('fills all three placeholders', () => {
    const filled = fillTemplate(TEMPLATE, 'abc', ['./', 'assets/x.js'], ['./']);
    expect(filled).toContain("BUILD_HASH = 'abc'");
    expect(filled).toContain('PRECACHE = ["./","assets/x.js"]');
    expect(filled).toContain('REQUIRED = ["./"]');
  });

  it('refuses a template that lacks a placeholder', () => {
    expect(() => fillTemplate("const BUILD_HASH = '__BUILD_HASH__';", 'a', [], [])).toThrow(
      WorkerTemplateError,
    );
  });

  it('writes sw.js into the built folder from the real template', () => {
    const dir = builtSite();
    const hash = writeServiceWorker(dir);
    const written = readFileSync(join(dir, 'sw.js'), 'utf8');
    expect(written).toContain(`'${hash}'`);
    expect(written).not.toContain('__PRECACHE_LIST__');
    expect(written).toContain('"assets/deep/inner-BBB.js"');
  });
});

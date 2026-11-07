import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { problemsIn } from '../../scripts/chunkSyntax.mjs';

describe('the built chunk check', () => {
  it.each([
    ['a class static block', 'class A { static { this.x = 1; } }', 'class static block'],
    ['a public class field', 'class A { x = 1; }', 'class field'],
    ['a private name', 'class A { #x; go() { return this.#x; } }', 'class field'],
    ['a regex lookbehind', 'const r = /(?<=a)b/;', 'regex lookbehind'],
    ['a negative lookbehind', 'const r = /(?<!a)b/;', 'regex lookbehind'],
    ['a regex v flag', 'const r = /[a]/v;', 'regex v flag'],
    ['top-level await', 'await 1;', 'top-level await'],
    ['structuredClone', 'structuredClone({});', 'API structuredClone'],
    ['findLast', '[1].findLast(Boolean);', 'API findLast'],
    ['toSorted', '[1].toSorted();', 'API toSorted'],
  ])('reports %s', (_name, code, expected) => {
    expect(problemsIn(code)).toContain(expected);
  });

  it.each([
    ['plain classes', 'class A { constructor() { this.x = 1; } static go() { return 2; } }'],
    ['optional chaining', 'const a = b?.c ?? 1;'],
    ['a named group regex', 'const r = /(?<y>a)/u;'],
    ['a function with await', 'async function go() { await 1; }'],
    ['a word in a string', "const s = 'static { structuredClone }';"],
  ])('passes %s', (_name, code) => {
    expect(problemsIn(code)).toEqual([]);
  });
});

describe('the build step', () => {
  it('runs the check with plain node, with nothing that can silently skip it', () => {
    const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(packageJson.scripts.build).toBe('vite build && node scripts/checkChunks.mjs');
    expect(packageJson.engines.node).toBeTruthy();
    expect(readFileSync('scripts/checkChunks.mjs', 'utf8')).not.toContain('import.meta.main');
  });
});

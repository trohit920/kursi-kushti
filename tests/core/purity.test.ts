import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const CORE_DIR = join(__dirname, '..', '..', 'src', 'core');

const FORBIDDEN: ReadonlyArray<[string, RegExp]> = [
  ['Math.random', /Math\.random/],
  ['Date', /\bDate\b/],
  ['document', /\bdocument\./],
  ['window', /\bwindow\./],
  ['three import', /from\s+['"]three['"]/],
  ['Math.sin', /Math\.sin/],
  ['Math.cos', /Math\.cos/],
  ['performance', /\bperformance\b/],
  ['import leaving src/core', /(?:from|import)\s*\(?\s*['"]\.\.\//],
  ['bare package import', /from\s+['"][^./]/],
];

function listSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listSources(full);
    return full.endsWith('.ts') ? [full] : [];
  });
}

describe('core purity', () => {
  const sources = listSources(CORE_DIR);

  it('finds core sources to scan', () => {
    expect(sources.length).toBeGreaterThan(0);
  });

  for (const [label, pattern] of FORBIDDEN) {
    it(`has no ${label} in src/core`, () => {
      const offenders = sources.filter((file) => pattern.test(readFileSync(file, 'utf8')));
      expect(offenders).toEqual([]);
    });
  }
});

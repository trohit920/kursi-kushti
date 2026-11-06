import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(join(__dirname, '..', '..', 'src', 'ui', 'screens.css'), 'utf8');

/** The declarations of the first rule whose selector is exactly the given one. */
function declarationsOf(selector: string): string {
  const start = CSS.search(new RegExp(`(^|\\n)${selector.replace(/[.#]/g, '\\$&')}\\s*\\{`));
  if (start < 0) return '';
  const open = CSS.indexOf('{', start);
  return CSS.slice(open + 1, CSS.indexOf('}', open));
}

describe('screens layer', () => {
  it('lets taps through the empty layer to the HUD and on-screen keys', () => {
    expect(declarationsOf('#screens')).toMatch(/pointer-events:\s*none/);
  });

  it('lets each screen catch its own taps', () => {
    expect(declarationsOf('.screen')).toMatch(/pointer-events:\s*auto/);
  });
});

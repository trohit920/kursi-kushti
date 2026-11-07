import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SELECT_CSS = readFileSync('src/ui/select.css', 'utf8');

describe('roster tile names', () => {
  it('never break a word in the middle just because it is long', () => {
    expect(SELECT_CSS).not.toMatch(/\.tile-name\s*\{[^}]*overflow-wrap: anywhere/);
    expect(SELECT_CSS).toMatch(/\.tile-name\s*\{[^}]*word-break: normal/);
  });

  it('give the name room on a small phone held sideways, by thinning the tile frame', () => {
    expect(SELECT_CSS).toMatch(/max-width: 700px\) and \(orientation: landscape\)/);
    expect(SELECT_CSS).toMatch(/max-width: 600px\) and \(orientation: landscape\)/);
  });
});

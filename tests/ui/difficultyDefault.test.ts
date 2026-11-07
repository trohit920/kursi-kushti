import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIFFICULTY_ORDER } from '../../src/ui/copy';

const MENU_LIST = readFileSync(
  join(__dirname, '..', '..', 'src', 'ui', 'screens', 'menuList.ts'),
  'utf8',
);
const DIFFICULTY_SCREEN = readFileSync(
  join(__dirname, '..', '..', 'src', 'ui', 'screens', 'difficulty.ts'),
  'utf8',
);

describe('the difficulty menu default', () => {
  it('lists Panchayat first', () => {
    expect(DIFFICULTY_ORDER[0]).toBe('panchayat');
  });

  it('builds its items in that order and focuses the first item when shown', () => {
    expect(DIFFICULTY_SCREEN).toContain('DIFFICULTY_ORDER.map');
    expect(MENU_LIST).toMatch(/this\.buttons\[0\]\?\.focus\(\)/);
  });
});

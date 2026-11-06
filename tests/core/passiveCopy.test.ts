import { describe, expect, it } from 'vitest';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';

describe('fighter passive copy', () => {
  it.each(Object.keys(FIGHTERS))('has a name and a line for the passive of %s', (id) => {
    const def = getFighterDef(id);
    expect(def.passiveName.length).toBeGreaterThan(0);
    expect(def.passiveLine.length).toBeGreaterThan(0);
  });

  it('lets fighters share an engine under different display names', () => {
    const names = new Set(
      Object.values(FIGHTERS)
        .filter((def) => def.passive === 'redTape')
        .map((def) => def.passiveName),
    );
    expect(names.size).toBeGreaterThan(1);
  });
});

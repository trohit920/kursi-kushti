import { describe, expect, it } from 'vitest';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import { PASSIVE_COPY } from '../../src/core/data/passiveCopy';

describe('PASSIVE_COPY', () => {
  it.each(Object.keys(FIGHTERS))('has a name and a line for the passive of %s', (id) => {
    const copy = PASSIVE_COPY[getFighterDef(id).passive];
    expect(copy.name.length).toBeGreaterThan(0);
    expect(copy.line.length).toBeGreaterThan(0);
  });
});

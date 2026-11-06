import { describe, expect, it } from 'vitest';
import { fighterChoice, opponentFor, PICKABLE_FIGHTER_IDS } from '../../src/ui/fighterPick';

describe('fighterChoice', () => {
  it.each(PICKABLE_FIGHTER_IDS)('names the fighter, archetype and passive for %s', (id) => {
    const choice = fighterChoice(id);
    expect(choice.name.length).toBeGreaterThan(0);
    expect(choice.archetype.length).toBeGreaterThan(0);
    expect(choice.passiveName.length).toBeGreaterThan(0);
    expect(choice.passiveLine.length).toBeGreaterThan(0);
    expect(choice.swatch).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('shows the two fighters with different names and passives', () => {
    const [first, second] = PICKABLE_FIGHTER_IDS.map(fighterChoice);
    expect(first?.name).not.toBe(second?.name);
    expect(first?.passiveName).not.toBe(second?.passiveName);
  });
});

describe('opponentFor', () => {
  it('gives the AI the other fighter', () => {
    expect(opponentFor('bhashan')).toBe('dashboard');
    expect(opponentFor('dashboard')).toBe('bhashan');
  });
});

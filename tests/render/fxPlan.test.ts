import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../src/core/types';
import { fxPlanFor } from '../../src/render/fxPlan';

const hit = (damage: number): GameEvent => ({
  type: 'hit',
  attacker: 0,
  defender: 1,
  moveId: 'punch',
  damage,
  x: 800,
  y: 110,
  z: 450,
  blocked: false,
});
const block: GameEvent = {
  type: 'block',
  attacker: 0,
  defender: 1,
  moveId: 'punch',
  damage: 10,
  x: 800,
  y: 110,
  z: 450,
};

describe('fxPlanFor', () => {
  it('bursts and flashes a fighter through a table, at the table', () => {
    const plan = fxPlanFor({ type: 'tableBreak', fighter: 1, x: 300, z: 200, damage: 100 });
    expect(plan?.anchor).toEqual({ world: { x: 300, y: 50, z: 200 } });
    expect(plan?.flashDefender).toBe(1);
    expect(plan?.particles).toBeGreaterThan(10);
  });

  it('has nothing to add for a count tick', () => {
    expect(fxPlanFor({ type: 'countTick', fighter: 0, seconds: 3 })).toBeNull();
  });

  it('gives sparks and no ring for a hit, more for a harder hit', () => {
    const light = fxPlanFor(hit(40));
    const heavy = fxPlanFor(hit(300));
    expect(light?.ring).toBeNull();
    expect(heavy?.particles ?? 0).toBeGreaterThan(light?.particles ?? 0);
    expect(heavy?.shake ?? 0).toBeGreaterThan(light?.shake ?? 0);
  });

  it('gives a ring for a block, a perfect block and a guard break, each a different colour', () => {
    const plans = [
      fxPlanFor(block),
      fxPlanFor({ type: 'perfectBlock', defender: 1 }),
      fxPlanFor({ type: 'guardBreak', defender: 1 }),
    ];
    for (const plan of plans) expect(plan?.ring).not.toBeNull();
    expect(new Set(plans.map((plan) => plan?.ring?.color)).size).toBe(3);
  });

  it('makes the perfect-block ring bigger than the plain block ring', () => {
    const plain = fxPlanFor(block)?.ring?.size ?? 0;
    const perfect = fxPlanFor({ type: 'perfectBlock', defender: 0 })?.ring?.size ?? 0;
    expect(perfect).toBeGreaterThan(plain);
  });

  it('anchors events that carry no position to the defender', () => {
    expect(fxPlanFor({ type: 'guardBreak', defender: 1 })?.anchor).toEqual({ fighter: 1 });
    expect(fxPlanFor(hit(40))?.anchor).toEqual({ world: { x: 800, y: 110, z: 450 } });
  });

  it('plans nothing for events without an effect', () => {
    expect(fxPlanFor({ type: 'roundStart' })).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { effectiveGain, HEAVY_HIT_DAMAGE, type SfxId, sfxForEvent } from '../../src/audio/sfxMap';
import type { GameEvent } from '../../src/core/types';

const BASE_HIT = {
  type: 'hit',
  attacker: 0,
  defender: 1,
  moveId: 'punch',
  damage: 40,
  x: 800,
  y: 110,
  z: 450,
  blocked: false,
} as const;

/** One sample of every GameEvent type; the Record key set makes a missing type a compile error. */
const SAMPLES: Record<GameEvent['type'], { event: GameEvent; expected: SfxId | null }> = {
  roundStart: { event: { type: 'roundStart' }, expected: null },
  fighterRise: {
    event: { type: 'fighterRise', fighter: 0, health: 900 },
    expected: 'perfectBlock',
  },
  countTick: { event: { type: 'countTick', fighter: 0, seconds: 9 }, expected: 'blip' },
  floorWarning: { event: { type: 'floorWarning', step: 1 }, expected: 'warning' },
  floorShrink: { event: { type: 'floorShrink', step: 1 }, expected: 'guardBreak' },
  itemSpawn: { event: { type: 'itemSpawn', item: 'chair', x: 1, z: 2 }, expected: 'blip' },
  itemPickup: { event: { type: 'itemPickup', fighter: 0, item: 'chair' }, expected: 'block' },
  itemSpent: { event: { type: 'itemSpent', fighter: 0, item: 'chair' }, expected: 'block' },
  tableBreak: {
    event: { type: 'tableBreak', fighter: 1, x: 1, z: 2, damage: 100 },
    expected: 'hitHeavy',
  },
  ko: { event: { type: 'ko', fighter: 1 }, expected: 'ko' },
  roundEnd: { event: { type: 'roundEnd', winner: 0 }, expected: null },
  matchEnd: { event: { type: 'matchEnd', winner: 0 }, expected: null },
  hit: { event: BASE_HIT, expected: 'hitLight' },
  block: {
    event: {
      type: 'block',
      attacker: 0,
      defender: 1,
      moveId: 'punch',
      damage: 2,
      x: 1,
      y: 1,
      z: 1,
    },
    expected: 'block',
  },
  perfectBlock: { event: { type: 'perfectBlock', defender: 1 }, expected: 'perfectBlock' },
  guardBreak: { event: { type: 'guardBreak', defender: 1 }, expected: 'guardBreak' },
  specialStart: { event: { type: 'specialStart', fighter: 0 }, expected: null },
  superStart: { event: { type: 'superStart', fighter: 0 }, expected: null },
  passive: { event: { type: 'passive', player: 0, passive: 'onARoll' }, expected: null },
  telegraph: {
    event: {
      type: 'telegraph',
      owner: 0,
      moveId: 'special',
      originX: 0,
      originZ: 450,
      dirX: 1000,
      dirZ: 0,
      near: 0,
      far: 100,
      halfDepth: 150,
      x0: 0,
      x1: 100,
      activeTick: 9,
      endTick: 20,
    },
    expected: 'warning',
  },
};

describe('sfxForEvent', () => {
  it.each(Object.entries(SAMPLES))('maps %s explicitly', (_type, { event, expected }) => {
    expect(sfxForEvent(event)).toBe(expected);
  });

  it('uses the heavy hit at and above the damage threshold', () => {
    expect(sfxForEvent({ ...BASE_HIT, damage: HEAVY_HIT_DAMAGE })).toBe('hitHeavy');
    expect(sfxForEvent({ ...BASE_HIT, damage: HEAVY_HIT_DAMAGE - 1 })).toBe('hitLight');
  });
});

describe('effectiveGain', () => {
  it.each([
    [0, 100, 0],
    [100, 0, 0],
    [100, 100, 1],
    [50, 100, 0.5],
    [80, 80, 0.64],
    [150, 100, 1],
    [-20, 100, 0],
    [100, 300, 1],
    [Number.NaN, 100, 0],
  ])('master %d, channel %d gives %d', (master, channel, expected) => {
    expect(effectiveGain(master, channel)).toBeCloseTo(expected, 6);
  });
});

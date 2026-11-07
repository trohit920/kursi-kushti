/** The AI on the floor: closing in on both axes, circling by tier, sidestepping zones, staying off walls. */

import { describe, expect, it } from 'vitest';
import { createAiMemory, decideAi } from '../../src/core/ai/ai';
import {
  DIFFICULTIES,
  type DifficultyId,
  type DifficultyParams,
} from '../../src/core/ai/difficulty';
import {
  ARENA_DEPTH,
  ARENA_WIDTH,
  FIGHTER_HALF_WIDTH,
  SPECIAL_MAX,
  SPECIAL_ZONE_HALF_DEPTH,
  TICKS_PER_SECOND,
} from '../../src/core/constants';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import { type FighterState, type MatchState, NO_INPUT } from '../../src/core/types';
import { ROSTER_IDS, skipIntro } from './helpers';

const SEED = 42;
const HEALTH = 3000;
const PERCENT = 100;
const MIDDLE_LINE_Z = 450;
const CLOSE_TICKS = 400;
/** Middle of mody's special box, so the shortest way out is sideways. */
const DEFENDER_X = 690;
const STRAFE_SEEDS = Array.from({ length: 300 }, (_, index) => index + 1);
const DODGE_SEEDS = Array.from({ length: 30 }, (_, index) => index + 1);
const WALL_SECONDS = 5;
const WALL_SCAN_SEEDS = [1, 2, 3];
const SCAN_TICK_LIMIT = 12000;
const SCAN_PARTNER_STEP = 3;
const SECOND_AI_SEED_OFFSET = 100;
const MIDDLE_MARGIN_X = 400;
const MIDDLE_MARGIN_Z = 225;
const MIN_MIDDLE_SHARE_PCT = 25;
const MAX_LOW_TIER_STRAFE_PCT = 10;
const MIN_HIGH_TIER_STRAFE_PCT = 25;
const MIN_PM_DODGE_PCT = 60;
const MAX_PANCHAYAT_DODGE_PCT = 25;
const SCAN_TIMEOUT_MS = 60000;
const TIERS: DifficultyId[] = ['panchayat', 'mla', 'cm', 'pm'];

/** Fight at the given floor positions with side 0 as the first id; no shields. */
function fightAt(
  [x0, z0]: [number, number],
  [x1, z1]: [number, number],
  ids: [string, string] = ['mody', 'cyber'],
): MatchState {
  const state = skipIntro(createMatch({ fighterIds: ids, seed: SEED }));
  for (const fighter of state.fighters) fighter.passive.shieldHp = 0;
  state.fighters[0].x = x0;
  state.fighters[0].z = z0;
  state.fighters[1].x = x1;
  state.fighters[1].z = z1;
  return state;
}

/** Squared straight-line gap between the fighters in world units. */
function gapSquared(state: MatchState): number {
  const [first, second] = state.fighters;
  return (first.x - second.x) ** 2 + (first.z - second.z) ** 2;
}

describe('closing the distance', () => {
  it.each([
    ['both axes', [300, 150], [1100, 750]],
    ['depth only', [700, 100], [700, 700]],
    ['width only', [200, 450], [1300, 450]],
  ] as Array<[string, [number, number], [number, number]]>)(
    'walks into punch range across %s',
    (_label, first, second) => {
      let state = fightAt(first, second);
      let memory = createAiMemory(SEED);
      const startGapX = Math.abs(second[0] - first[0]);
      const startGapZ = Math.abs(second[1] - first[1]);
      const reach = getMove('punch').reach;
      let closed = false;
      for (let tick = 0; tick < CLOSE_TICKS && !closed; tick++) {
        const decision = decideAi(state, 0, DIFFICULTIES.pm, memory);
        memory = decision.memory;
        state = stepMatch(state, [decision.input, NO_INPUT]);
        closed = gapSquared(state) <= reach * reach;
      }
      const end = state.fighters[0];
      expect(closed).toBe(true);
      if (startGapX > reach) expect(Math.abs(second[0] - end.x)).toBeLessThan(startGapX);
      if (startGapZ > reach) expect(Math.abs(second[1] - end.z)).toBeLessThan(startGapZ);
    },
  );
});

/** Share of fresh decisions, in percent, that move the AI sideways while the foe stands in punch range. */
function strafeShare(params: DifficultyParams): number {
  const state = fightAt([700, MIDDLE_LINE_Z], [780, MIDDLE_LINE_Z]);
  let sideways = 0;
  for (const seed of STRAFE_SEEDS) {
    const { input } = decideAi(state, 0, params, createAiMemory(seed));
    if (input.up || input.down) sideways += 1;
  }
  return (sideways * PERCENT) / STRAFE_SEEDS.length;
}

describe('circling by tier', () => {
  it('rarely circles at the lowest tier and often at the highest', () => {
    expect(strafeShare(DIFFICULTIES.panchayat)).toBeLessThanOrEqual(MAX_LOW_TIER_STRAFE_PCT);
    expect(strafeShare(DIFFICULTIES.pm)).toBeGreaterThanOrEqual(MIN_HIGH_TIER_STRAFE_PCT);
  });

  it('circles more at every step up the ladder', () => {
    const shares = TIERS.map((tier) => strafeShare(DIFFICULTIES[tier]));
    expect(shares).toEqual([...shares].sort((left, right) => left - right));
    expect(new Set(shares).size).toBe(shares.length);
  });
});

/** Plays a special aimed at an AI defender (side 1) and returns the defender afterwards. */
function defendSpecial(params: DifficultyParams, seed: number): FighterState {
  let state = fightAt([500, MIDDLE_LINE_Z], [DEFENDER_X, MIDDLE_LINE_Z]);
  state.fighters[0].special = SPECIAL_MAX;
  let memory = createAiMemory(seed);
  const move = getMove('mody_special');
  for (let tick = 0; tick < move.startup + move.active + 2; tick++) {
    const decision = decideAi(state, 1, params, memory);
    memory = decision.memory;
    const press = tick === 0 ? { ...NO_INPUT, special: true } : NO_INPUT;
    state = stepMatch(state, [press, decision.input]);
  }
  return state.fighters[1];
}

describe('sidestepping a special', () => {
  const ALWAYS_DODGE: DifficultyParams = { ...DIFFICULTIES.pm, dodgePct: PERCENT, meterPct: 0 };

  it('leaves the zone sideways when it decides to dodge', () => {
    const clear = SPECIAL_ZONE_HALF_DEPTH + FIGHTER_HALF_WIDTH;
    for (const seed of DODGE_SEEDS) {
      const defender = defendSpecial(ALWAYS_DODGE, seed);
      expect(defender.health).toBe(HEALTH);
      expect(Math.abs(defender.z - MIDDLE_LINE_Z)).toBeGreaterThanOrEqual(clear);
    }
  });

  it('dodges far more often at pm than at panchayat', () => {
    const dodgedPercent = (tier: DifficultyId): number =>
      (DODGE_SEEDS.filter((seed) => defendSpecial(DIFFICULTIES[tier], seed).health === HEALTH)
        .length *
        PERCENT) /
      DODGE_SEEDS.length;
    expect(dodgedPercent('pm')).toBeGreaterThanOrEqual(MIN_PM_DODGE_PCT);
    expect(dodgedPercent('panchayat')).toBeLessThanOrEqual(MAX_PANCHAYAT_DODGE_PCT);
  });
});

/** True when the fighter is touching a wall, whatever it is doing: every pinned tick counts. */
function standsOnWall(fighter: FighterState): boolean {
  return (
    fighter.x <= FIGHTER_HALF_WIDTH ||
    fighter.x >= ARENA_WIDTH - FIGHTER_HALF_WIDTH ||
    fighter.z <= FIGHTER_HALF_WIDTH ||
    fighter.z >= ARENA_DEPTH - FIGHTER_HALF_WIDTH
  );
}

/** True when the fighter is in the central part of the arena, away from every wall. */
function inMiddle(fighter: FighterState): boolean {
  return (
    fighter.x > MIDDLE_MARGIN_X &&
    fighter.x < ARENA_WIDTH - MIDDLE_MARGIN_X &&
    fighter.z > MIDDLE_MARGIN_Z &&
    fighter.z < ARENA_DEPTH - MIDDLE_MARGIN_Z
  );
}

interface FloorStats {
  longestWallRun: number;
  middleTicks: number;
  fightTicks: number;
}

const scanCache = new Map<DifficultyId, FloorStats>();

/** Plays AI against AI at one tier (once per tier) and measures wall time and middle time of the fight phase. */
function scanFloor(tier: DifficultyId): FloorStats {
  const cached = scanCache.get(tier);
  if (cached !== undefined) return cached;
  const params = DIFFICULTIES[tier];
  const stats: FloorStats = { longestWallRun: 0, middleTicks: 0, fightTicks: 0 };
  for (const [index, first] of ROSTER_IDS.entries()) {
    const second = ROSTER_IDS[(index + SCAN_PARTNER_STEP) % ROSTER_IDS.length] ?? first;
    for (const seed of WALL_SCAN_SEEDS) {
      let state = createMatch({ fighterIds: [first, second], seed });
      let left = createAiMemory(seed);
      let right = createAiMemory(seed + SECOND_AI_SEED_OFFSET);
      const runs = [0, 0];
      for (let tick = 0; tick < SCAN_TICK_LIMIT && state.phase !== 'matchEnd'; tick++) {
        const a = decideAi(state, 0, params, left);
        const b = decideAi(state, 1, params, right);
        left = a.memory;
        right = b.memory;
        state = stepMatch(state, [a.input, b.input]);
        if (state.phase !== 'fight') {
          runs.fill(0);
          continue;
        }
        state.fighters.forEach((fighter, side) => {
          runs[side] = standsOnWall(fighter) ? (runs[side] ?? 0) + 1 : 0;
          stats.longestWallRun = Math.max(stats.longestWallRun, runs[side] ?? 0);
          stats.fightTicks += 1;
          if (inMiddle(fighter)) stats.middleTicks += 1;
        });
      }
    }
  }
  scanCache.set(tier, stats);
  return stats;
}

describe('staying off the walls', () => {
  it.each(TIERS)(
    'never stands on a wall for more than 5 seconds at %s',
    (tier) => {
      expect(scanFloor(tier).longestWallRun).toBeLessThan(WALL_SECONDS * TICKS_PER_SECOND);
    },
    SCAN_TIMEOUT_MS,
  );

  it.each(TIERS)(
    'fights in the middle of the arena a fair share of the time at %s',
    (tier) => {
      const stats = scanFloor(tier);
      expect((stats.middleTicks * PERCENT) / stats.fightTicks).toBeGreaterThanOrEqual(
        MIN_MIDDLE_SHARE_PCT,
      );
    },
    SCAN_TIMEOUT_MS,
  );
});

/** Plays one whole cm AI-versus-AI match and returns its result and final numbers. */
function aiMatch(ids: [string, string], seed: number): string {
  const params = DIFFICULTIES.cm;
  let state = createMatch({ fighterIds: ids, seed });
  let first = createAiMemory(seed);
  let second = createAiMemory(seed + SECOND_AI_SEED_OFFSET);
  while (state.phase !== 'matchEnd') {
    const a = decideAi(state, 0, params, first);
    const b = decideAi(state, 1, params, second);
    first = a.memory;
    second = b.memory;
    state = stepMatch(state, [a.input, b.input]);
  }
  const [one, two] = state.fighters;
  const [firstWins, secondWins] = state.roundWins;
  return `winner ${state.winner} tick ${state.tick} wins ${firstWins} ${secondWins} | health ${one.health} ${two.health} | x ${one.x} ${two.x} | z ${one.z} ${two.z}`;
}

// Regression snapshots of whole matches played by the 3D AI. They were recorded when the AI learned
// to move in depth (Task 24); re-record them only for an intended change to AI or combat rules.
// Re-recorded in Task 32 for the easier AI tiers, and again when the cm and pm tiers and the
// per-fighter damage were retuned for roster fairness.
describe('recorded 3D AI matches', () => {
  it('end with the recorded numbers', () => {
    expect(aiMatch(['mody', 'cyber'], SEED)).toMatchInlineSnapshot(
      `"winner 0 tick 9479 wins 2 1 | health 500 130 | x 1276 1259 | z 466 663"`,
    );
    expect(aiMatch(['anna', 'tez'], SEED + 1)).toMatchInlineSnapshot(
      `"winner 0 tick 7722 wins 2 0 | health 900 368 | x 1188 1043 | z 266 182"`,
    );
    expect(aiMatch(['rahool', 'palti'], SEED + 2)).toMatchInlineSnapshot(
      `"winner 0 tick 5343 wins 2 0 | health 1377 0 | x 391 245 | z 282 266"`,
    );
  });
});

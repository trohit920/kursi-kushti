import { describe, expect, it } from 'vitest';
import { SHIELD_COOLDOWN_TICKS, SHIELD_HP, SPECIAL_MAX, SUPER_MAX } from '../../src/core/constants';
import { createMatch, stepMatch } from '../../src/core/match';
import { applyIncoming, outgoingDamage, tickPassive } from '../../src/core/passives';
import { randomInt } from '../../src/core/rng';
import { createFighter } from '../../src/core/rounds';
import {
  type FighterState,
  type GameEvent,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';
import { deepFreeze, run, skipIntro } from './helpers';

const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const PARRY: InputFrame = { ...NO_INPUT, parry: true };
const GAP = 80;
const MIDDLE = 800;
const SETTLE_TICKS = 30;
const PARRY_PREROLL_TICKS = 20;
const SEED = 42;

function setup(ids: [string, string]): MatchState {
  return skipIntro(createMatch({ fighterIds: ids, seed: SEED }));
}

function place(state: MatchState): MatchState {
  const first = { ...state.fighters[0], x: MIDDLE - GAP / 2 };
  const second = { ...state.fighters[1], x: MIDDLE + GAP / 2 };
  return { ...state, fighters: [first, second] };
}

interface Outcome {
  state: MatchState;
  events: GameEvent[];
  /** Match tick of each event, parallel to `events`. */
  ticks: number[];
}

/** One punch by `attacker` at a defender holding `defense`, then a settle period. */
function exchange(start: MatchState, attacker: 0 | 1, defense: InputFrame = NO_INPUT): Outcome {
  const pair = (input: InputFrame, other: InputFrame): [InputFrame, InputFrame] =>
    attacker === 0 ? [input, other] : [other, input];
  let state = run(place(start), pair(NO_INPUT, defense), PARRY_PREROLL_TICKS);
  state = place(state);
  const events: GameEvent[] = [];
  const ticks: number[] = [];
  for (let i = 0; i < SETTLE_TICKS; i++) {
    state = stepMatch(state, pair(i === 0 ? PUNCH : NO_INPUT, defense));
    for (const event of state.events) {
      events.push(event);
      ticks.push(state.tick);
    }
  }
  return { state, events, ticks };
}

function damages(events: GameEvent[], type: 'hit' | 'block'): number[] {
  return events.flatMap((event) => (event.type === type ? [event.damage] : []));
}

describe('pure passive functions', () => {
  const orator = (stacks: number): FighterState => {
    const fighter = createFighter('bhashan', 500, 1);
    return { ...fighter, passive: { ...fighter.passive, rollStacks: stacks } };
  };

  it.each([
    [0, 40],
    [1, 42],
    [3, 46],
    [5, 50],
  ])('On a Roll with %i stacks turns 40 into %i', (stacks, expected) => {
    const defender = createFighter('dashboard', 1100, -1);
    expect(outgoingDamage(orator(stacks), defender, 40, 0)).toBe(expected);
  });

  it('truncates scaled damage to an integer', () => {
    const defender = createFighter('dashboard', 1100, -1);
    expect(outgoingDamage(orator(1), defender, 33, 0)).toBe(34);
  });

  it('leaves damage alone for attackers without an offensive passive', () => {
    const attacker = createFighter('dashboard', 500, 1);
    expect(outgoingDamage(attacker, orator(0), 40, 0)).toBe(40);
  });

  it('breaks a full shield with 100 damage and lets 20 through', () => {
    const defender = deepFreeze(createFighter('dashboard', 1100, -1));
    const result = applyIncoming(defender, 100);
    expect(result.damage).toBe(20);
    expect(result.fighter.passive.shieldHp).toBe(0);
    expect(result.fighter.passive.shieldCooldown).toBe(SHIELD_COOLDOWN_TICKS);
    expect(result.flinch).toBe(true);
    expect(defender.passive.shieldHp).toBe(SHIELD_HP);
  });

  it('passes damage through unchanged without a shield', () => {
    const result = applyIncoming(createFighter('bhashan', 500, 1), 40);
    expect(result.damage).toBe(40);
    expect(result.flinch).toBe(true);
  });

  it('starts the shield full only for Firewall Patch', () => {
    expect(createFighter('dashboard', 0, 1).passive.shieldHp).toBe(SHIELD_HP);
    expect(createFighter('bhashan', 0, 1).passive.shieldHp).toBe(0);
  });

  it('returns the same passive state when ticking a fighter with nothing pending', () => {
    const fighter = deepFreeze(createFighter('dashboard', 0, 1));
    expect(tickPassive(fighter).passive).toEqual(fighter.passive);
  });
});

describe('On a Roll in real play', () => {
  const mirror: [string, string] = ['bhashan', 'bhashan'];

  it('deals 40, 42, 44, 46, 48, 50 and then stays at 50', () => {
    let state = setup(mirror);
    const dealt: number[] = [];
    for (let i = 0; i < 7; i++) {
      const outcome = exchange(state, 0);
      state = outcome.state;
      dealt.push(...damages(outcome.events, 'hit'));
    }
    expect(dealt).toEqual([40, 42, 44, 46, 48, 50, 50]);
    expect(state.fighters[0].passive.rollStacks).toBe(5);
  });

  it('emits one passive event per stack gained', () => {
    const outcome = exchange(setup(mirror), 0);
    const passive = outcome.events.filter((event) => event.type === 'passive');
    expect(passive).toEqual([{ type: 'passive', player: 0, passive: 'onARoll' }]);
  });

  it('clears stacks when the attacker takes a hit', () => {
    let state = setup(mirror);
    for (let i = 0; i < 3; i++) state = exchange(state, 0).state;
    expect(state.fighters[0].passive.rollStacks).toBe(3);
    state = exchange(state, 1).state;
    expect(state.fighters[0].passive.rollStacks).toBe(0);
    expect(state.fighters[1].passive.rollStacks).toBe(1);
  });

  it('does not stack on blocked hits and chips from the scaled damage', () => {
    let state = setup(mirror);
    for (let i = 0; i < 2; i++) state = exchange(state, 0).state;
    const blocked = exchange(state, 0, PARRY);
    expect(damages(blocked.events, 'block')).toEqual([11]);
    expect(blocked.state.fighters[0].passive.rollStacks).toBe(2);
  });

  it('keeps the stacks of a defender who blocks', () => {
    let state = setup(mirror);
    for (let i = 0; i < 2; i++) state = exchange(state, 1).state;
    const blocked = exchange(state, 0, PARRY);
    expect(damages(blocked.events, 'block')).toEqual([10]);
    expect(blocked.state.fighters[1].passive.rollStacks).toBe(2);
  });
});

describe('Firewall Patch in real play', () => {
  const versus: [string, string] = ['bhashan', 'dashboard'];

  it('soaks a 40 damage punch into the shield and still flinches', () => {
    let state = place(setup(versus));
    for (let i = 0; i < SETTLE_TICKS; i++) {
      state = stepMatch(state, [i === 0 ? PUNCH : NO_INPUT, NO_INPUT]);
      if (state.events.some((event) => event.type === 'hit')) break;
    }
    const [attacker, defender] = state.fighters;
    expect(defender.passive.shieldHp).toBe(SHIELD_HP - 40);
    expect(defender.health).toBe(defender.maxHealth);
    expect(defender.action).toBe('hitstun');
    expect(defender.knockbackX).toBeGreaterThan(0);
    expect(attacker.super).toBe(40);
    expect(defender.super).toBe(0);
  });

  it('breaks on the second punch, announces it, and returns 600 ticks later', () => {
    const first = exchange(setup(['dashboard', 'dashboard']), 0);
    const breaking = exchange(first.state, 0);
    const defender = breaking.state.fighters[1];
    expect(defender.passive.shieldHp).toBe(0);
    expect(defender.health).toBe(defender.maxHealth);
    const shield: GameEvent = { type: 'passive', player: 1, passive: 'firewallPatch' };
    const breakIndex = breaking.events.findIndex((event) => event.type === 'passive');
    expect(breaking.events[breakIndex]).toEqual(shield);
    const breakTick = breaking.ticks[breakIndex] ?? -1;

    let state = breaking.state;
    let returnTick = -1;
    while (returnTick < 0 && state.tick < breakTick + SHIELD_COOLDOWN_TICKS + 5) {
      state = stepMatch(state, [NO_INPUT, NO_INPUT]);
      if (state.events.some((event) => event.type === 'passive')) returnTick = state.tick;
    }
    expect(returnTick - breakTick).toBe(SHIELD_COOLDOWN_TICKS);
    expect(state.fighters[1].passive.shieldHp).toBe(SHIELD_HP);
  });

  it('lets 10 through when a 50 damage hit meets 40 shield left', () => {
    const start = place(setup(versus));
    const attacker = { ...start.fighters[0] };
    attacker.passive = { ...attacker.passive, rollStacks: 5 };
    const defender = { ...start.fighters[1] };
    defender.passive = { ...defender.passive, shieldHp: 40 };
    let state: MatchState = { ...start, fighters: [attacker, defender] };
    const events: GameEvent[] = [];
    for (let i = 0; i < SETTLE_TICKS; i++) {
      state = stepMatch(state, [i === 0 ? PUNCH : NO_INPUT, NO_INPUT]);
      events.push(...state.events);
    }
    expect(damages(events, 'hit')).toEqual([50]);
    expect(state.fighters[1].health).toBe(state.fighters[1].maxHealth - 10);
    expect(state.fighters[1].passive.shieldHp).toBe(0);
    expect(events).toContainEqual({ type: 'passive', player: 1, passive: 'firewallPatch' });
  });

  it('absorbs chip damage from a block', () => {
    const shielded = exchange(setup(['dashboard', 'bhashan']), 1, PARRY);
    const defender = shielded.state.fighters[0];
    expect(damages(shielded.events, 'block')).toEqual([10]);
    expect(defender.passive.shieldHp).toBe(SHIELD_HP - 10);
    expect(defender.health).toBe(defender.maxHealth);
  });
});

describe('mirror matches', () => {
  const CHOICES: InputFrame[] = [
    NO_INPUT,
    { ...NO_INPUT, right: true },
    { ...NO_INPUT, left: true },
    { ...NO_INPUT, jump: true },
    { ...NO_INPUT, special: true },
    { ...NO_INPUT, super: true },
    PUNCH,
    { ...NO_INPUT, kick: true },
    PARRY,
  ];
  const BLOCK_TICKS = 10;
  const BLOCKS = 120;
  const REFILL_EVERY = 20;

  function fullMeters(fighter: FighterState): FighterState {
    return { ...fighter, special: SPECIAL_MAX, super: SUPER_MAX };
  }

  function mirrored(input: InputFrame): InputFrame {
    return { ...input, left: input.right, right: input.left };
  }

  function mirrorFighter(fighter: FighterState): FighterState {
    return {
      ...fighter,
      x: 2 * MIDDLE - fighter.x,
      facing: fighter.facing === 1 ? -1 : 1,
      velocityX: 0 - fighter.velocityX,
      knockbackX: 0 - fighter.knockbackX,
      previousInput: mirrored(fighter.previousInput),
    };
  }

  it.each([['bhashan'], ['dashboard']])(
    'keeps %s mirrored under identical mirrored scripts for seed 42',
    (id) => {
      let state = skipIntro(createMatch({ fighterIds: [id, id], seed: SEED }));
      let rng = SEED;
      let hits = 0;
      let zoneMoves = 0;
      for (let block = 0; block < BLOCKS; block++) {
        if (block % REFILL_EVERY === 0) {
          state = {
            ...state,
            fighters: [fullMeters(state.fighters[0]), fullMeters(state.fighters[1])],
          };
        }
        const draw = randomInt(rng, CHOICES.length);
        rng = draw.state;
        const input = CHOICES[draw.value] ?? NO_INPUT;
        for (let i = 0; i < BLOCK_TICKS; i++) {
          state = stepMatch(state, [input, mirrored(input)]);
          hits += state.events.filter((event) => event.type === 'hit').length;
          zoneMoves += state.events.filter(
            (event) => event.type === 'specialStart' || event.type === 'superStart',
          ).length;
        }
      }
      expect(hits).toBeGreaterThan(0);
      expect(zoneMoves).toBeGreaterThan(0);
      expect(state.fighters[0]).toEqual(mirrorFighter(state.fighters[1]));
    },
  );
});

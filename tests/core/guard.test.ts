import { describe, expect, it } from 'vitest';
import {
  CHIP_DIVISOR,
  GUARD_BROKEN_TICKS,
  MAX_HEALTH,
  PARRY_REPRESS_LOCKOUT_TICKS,
  PERFECT_BLOCK_WINDOW_TICKS,
  PERFECT_STUN_TICKS,
  PERFECT_SUPER_BONUS,
} from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import { resolveDefense } from '../../src/core/guard';
import { createMatch, stepMatch } from '../../src/core/match';
import {
  type FighterAction,
  type FighterState,
  type GameEvent,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';
import { fighterOf, run, skipIntro } from './helpers';

const SEED = 42;
const KICK_MOVE = getMove('kick');
const PUNCH_MOVE = getMove('punch');
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const KICK: InputFrame = { ...NO_INPUT, kick: true };
const PARRY: InputFrame = { ...NO_INPUT, parry: true };
const NEAR_ATTACKER_X = 500;
const NEAR_DEFENDER_X = 560;
const FAR_DEFENDER_X = 900;
const KICK_PRESS_TICK = 12;
const KICK_HIT_TICK = KICK_PRESS_TICK + KICK_MOVE.startup;
const LONG_HOLD = 20;
const FIGHT_HEALTH = MAX_HEALTH;
const HELD_FOREVER_TICKS = 600;
const FINISHER_ID = 'mody_finisher_a';
const FINISHER = getMove(FINISHER_ID);
const FINISHER_PERFECT_LEAD = 3;
const CHAIN_MAX_TICKS = 120;
const MAX_AIR_TICKS = 80;
const REPRESS_LEAD = 7;
const PUNCH_TOTAL_TICKS = PUNCH_MOVE.startup + PUNCH_MOVE.active + PUNCH_MOVE.recovery + 1;

/** Fresh fight with the pair standing close enough for a punch or kick to connect. */
function nearFight(): MatchState {
  const base = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED }));
  // Mechanics under test predate Firewall Patch; start with the shield spent so damage is unabsorbed.
  base.fighters[1].passive.shieldHp = 0;
  base.fighters[0].x = NEAR_ATTACKER_X;
  base.fighters[1].x = NEAR_DEFENDER_X;
  return base;
}

/** Plays one kick by fighter 0; fighter 1 presses parry `lead` ticks before the kick lands. */
function kickIntoParry(lead: number): { state: MatchState; events: GameEvent[] } {
  let state = nearFight();
  const events: GameEvent[] = [];
  for (let tick = 0; tick <= KICK_HIT_TICK; tick++) {
    const attacker = tick === KICK_PRESS_TICK ? KICK : NO_INPUT;
    const defender = tick >= KICK_HIT_TICK - lead ? PARRY : NO_INPUT;
    state = stepMatch(state, [attacker, defender]);
    events.push(...state.events);
  }
  return { state, events };
}

describe('constants', () => {
  it('uses the specified values', () => {
    expect(CHIP_DIVISOR).toBe(4);
    expect(PERFECT_BLOCK_WINDOW_TICKS).toBe(8);
    expect(PERFECT_STUN_TICKS).toBe(30);
    expect(PERFECT_SUPER_BONUS).toBe(250);
    expect(GUARD_BROKEN_TICKS).toBe(40);
  });
});

describe('normal block', () => {
  it('reduces a kick from 60 to 15 and gives blockstun when parry is held long before impact', () => {
    const { state, events } = kickIntoParry(LONG_HOLD);
    const defender = state.fighters[1];
    expect(defender.health).toBe(FIGHT_HEALTH - KICK_MOVE.damage / CHIP_DIVISOR);
    expect(defender.health).toBe(FIGHT_HEALTH - 15);
    expect(defender.action).toBe('blockstun');
    expect(defender.actionTicks).toBe(KICK_MOVE.blockstun);
    expect(events.some((event) => event.type === 'block')).toBe(true);
    expect(events.some((event) => event.type === 'hit')).toBe(false);
  });

  it('treats a parry pressed 9 ticks before impact as a normal block', () => {
    const { state, events } = kickIntoParry(PERFECT_BLOCK_WINDOW_TICKS + 1);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH - 15);
    expect(state.fighters[1].action).toBe('blockstun');
    expect(events.some((event) => event.type === 'perfectBlock')).toBe(false);
  });

  it('halves the knockback with truncation and counts supers from the chip', () => {
    const { state } = kickIntoParry(LONG_HOLD);
    const attacker = state.fighters[0];
    const defender = state.fighters[1];
    expect(defender.knockbackX).toBe(Math.trunc(KICK_MOVE.knockback / 2));
    expect(attacker.super).toBe(15);
    expect(defender.super).toBe(Math.trunc(15 / 2));
  });

  it('keeps the chain alive but does not count a combo hit', () => {
    const { state } = kickIntoParry(LONG_HOLD);
    expect(state.fighters[0].attack?.connected).toBe(true);
    expect(state.fighters[0].chain).toEqual(['kick']);
    expect(state.fighters[0].comboHits).toBe(0);
  });

  it('blocks from either side, since facing is not required', () => {
    let state = nearFight();
    state.fighters[0].x = NEAR_DEFENDER_X + 20;
    state.fighters[1].x = NEAR_ATTACKER_X;
    state = run(state, [NO_INPUT, PARRY], KICK_PRESS_TICK);
    state = stepMatch(state, [KICK, PARRY]);
    state = run(state, [NO_INPUT, PARRY], KICK_MOVE.startup);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH - 15);
  });

  it('keeps blocking when blockstun ends while parry is still held', () => {
    const { state } = kickIntoParry(LONG_HOLD);
    const after = run(state, [NO_INPUT, PARRY], KICK_MOVE.blockstun + 1);
    expect(after.fighters[1].action).toBe('block');
  });
});

describe('perfect block', () => {
  it.each([0, 1, PERFECT_BLOCK_WINDOW_TICKS])('parry %i ticks before impact is perfect', (lead) => {
    const { state, events } = kickIntoParry(lead);
    const [attacker, defender] = state.fighters;
    expect(defender.health).toBe(FIGHT_HEALTH);
    expect(defender.super).toBe(PERFECT_SUPER_BONUS);
    expect(attacker.action).toBe('hitstun');
    expect(attacker.actionTicks).toBe(PERFECT_STUN_TICKS);
    expect(attacker.attack).toBeNull();
    expect(attacker.chain).toEqual([]);
    expect(attacker.super).toBe(0);
    expect(events).toContainEqual({ type: 'perfectBlock', defender: 1 });
  });

  it('frees the attacker only after the full stun', () => {
    const { state } = kickIntoParry(PERFECT_BLOCK_WINDOW_TICKS);
    const almost = run(state, [NO_INPUT, PARRY], PERFECT_STUN_TICKS - 1);
    expect(almost.fighters[0].action).toBe('hitstun');
    const done = stepMatch(almost, [NO_INPUT, PARRY]);
    expect(done.fighters[0].action).toBe('idle');
  });

  it('beats a guard-break move', () => {
    let state = nearFight();
    state.fighters[0].attack = {
      moveId: FINISHER_ID,
      frame: 0,
      hasHit: false,
      brokeGuard: false,
      connected: false,
      dirX: 1000,
      dirZ: 0,
    };
    state.fighters[0].action = 'attack';
    state.fighters[0].chain = ['punch', 'punch'];
    const events: GameEvent[] = [];
    for (let tick = 0; tick < FINISHER.startup; tick++) {
      const defender = tick >= FINISHER.startup - 1 - FINISHER_PERFECT_LEAD ? PARRY : NO_INPUT;
      state = stepMatch(state, [NO_INPUT, defender]);
      events.push(...state.events);
    }
    expect(events.some((event) => event.type === 'perfectBlock')).toBe(true);
    expect(events.some((event) => event.type === 'guardBreak')).toBe(false);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH);
    expect(state.fighters[1].action).toBe('block');
    expect(state.fighters[0].action).toBe('hitstun');
  });
});

/** Plays the attacker's punch, punch, kick chain into a defender that holds parry throughout. */
function chainIntoHeldBlock(): { state: MatchState; events: GameEvent[] } {
  const buttons = [PUNCH, PUNCH, KICK];
  let state = run(nearFight(), [NO_INPUT, PARRY], KICK_PRESS_TICK);
  state = stepMatch(state, [PUNCH, PARRY]);
  const events: GameEvent[] = [];
  for (let tick = 0; tick < CHAIN_MAX_TICKS; tick++) {
    const fighter = state.fighters[0];
    const next = buttons[fighter.chain.length];
    const ready =
      fighter.attack?.connected === true &&
      fighter.bufferedButton === null &&
      next !== undefined &&
      tick % 2 === 0;
    state = stepMatch(state, [ready && next !== undefined ? next : NO_INPUT, PARRY]);
    events.push(...state.events);
    if (events.some((event) => event.type === 'guardBreak')) break;
  }
  return { state, events };
}

describe('guard break', () => {
  it('breaks a held block with full damage and the guardBroken state', () => {
    const { state, events } = chainIntoHeldBlock();
    const defender = state.fighters[1];
    const chip = PUNCH_MOVE.damage / CHIP_DIVISOR;
    expect(events.filter((event) => event.type === 'block')).toHaveLength(2);
    expect(events).toContainEqual({ type: 'guardBreak', defender: 1 });
    expect(defender.health).toBe(FIGHT_HEALTH - 2 * chip - FINISHER.damage);
    expect(defender.action).toBe('guardBroken');
    expect(defender.actionTicks).toBe(GUARD_BROKEN_TICKS);
    expect(state.fighters[0].super).toBe(2 * chip + FINISHER.damage);
    expect(defender.super).toBe(2 * Math.trunc(chip / 2) + Math.trunc(FINISHER.damage / 2));
    expect(state.fighters[0].comboHits).toBe(1);
  });

  it('keeps the defender helpless for the full duration even while parry is held', () => {
    const { state } = chainIntoHeldBlock();
    let current = state;
    for (let tick = 1; tick < GUARD_BROKEN_TICKS; tick++) {
      current = stepMatch(current, [NO_INPUT, tick % 2 === 1 ? PARRY : NO_INPUT]);
      expect(current.fighters[1].action).toBe('guardBroken');
    }
    current = stepMatch(current, [NO_INPUT, PARRY]);
    expect(current.fighters[1].action).toBe('block');
    expect(current.fighters[1].perfectWindow).toBe(false);
    current = stepMatch(current, [NO_INPUT, NO_INPUT]);
    expect(current.fighters[1].action).toBe('idle');
  });
});

describe('parry rules', () => {
  /** Steps fighter 1 through the given inputs and returns the final state. */
  function play(state: MatchState, inputs: InputFrame[]): MatchState {
    return inputs.reduce((current, input) => stepMatch(current, [NO_INPUT, input]), state);
  }

  it('does nothing in the air, then blocks without perfect credit once landed', () => {
    let state = nearFight();
    state = play(state, [{ ...NO_INPUT, jump: true }, PARRY, PARRY]);
    expect(state.fighters[1].grounded).toBe(false);
    expect(state.fighters[1].action).toBe('jump');
    for (let tick = 0; tick < MAX_AIR_TICKS && !state.fighters[1].grounded; tick++) {
      state = play(state, [PARRY]);
      if (!state.fighters[1].grounded) expect(state.fighters[1].action).toBe('jump');
    }
    expect(state.fighters[1].grounded).toBe(true);
    state = play(state, [PARRY]);
    expect(state.fighters[1].action).toBe('block');
    expect(state.fighters[1].perfectWindow).toBe(false);
  });

  it('does nothing during the fighter own attack', () => {
    const state = play(nearFight(), [PUNCH, { ...PUNCH, parry: true }]);
    expect(state.fighters[1].action).toBe('attack');
  });

  it('does nothing during hitstun', () => {
    let state = stepMatch(nearFight(), [PUNCH, NO_INPUT]);
    state = run(state, [NO_INPUT, NO_INPUT], PUNCH_MOVE.startup);
    expect(state.fighters[1].action).toBe('hitstun');
    state = play(state, [PARRY]);
    expect(state.fighters[1].action).toBe('hitstun');
  });

  it('holding parry stops walking', () => {
    const state = nearFight();
    state.fighters[1].x = FAR_DEFENDER_X;
    const startX = state.fighters[1].x;
    const after = play(
      state,
      Array.from({ length: 10 }, () => ({ ...PARRY, right: true })),
    );
    expect(after.fighters[1].action).toBe('block');
    expect(after.fighters[1].x).toBe(startX);
  });

  it('never expires while held', () => {
    const after = play(
      nearFight(),
      Array.from({ length: HELD_FOREVER_TICKS }, () => PARRY),
    );
    expect(after.fighters[1].action).toBe('block');
  });

  it('starts an attack only after the block is released', () => {
    let state = play(nearFight(), [PARRY, PARRY]);
    state = play(state, [{ ...PARRY, punch: true }, PARRY]);
    expect(state.fighters[1].attack).toBeNull();
    expect(state.fighters[1].action).toBe('block');
    state = play(state, [NO_INPUT, PUNCH]);
    expect(state.fighters[1].attack?.moveId).toBe('punch');
    expect(state.fighters[1].action).toBe('attack');
  });

  it('blocks once hitstun ends when parry stayed held, with no perfect credit', () => {
    let state = stepMatch(nearFight(), [PUNCH, NO_INPUT]);
    state = run(state, [NO_INPUT, NO_INPUT], PUNCH_MOVE.startup);
    expect(state.fighters[1].action).toBe('hitstun');
    state = run(state, [NO_INPUT, PARRY], PUNCH_MOVE.hitstun + 2);
    expect(state.fighters[1].action).toBe('block');
    expect(state.fighters[1].perfectWindow).toBe(false);
  });

  it('blocks once its own attack ends when parry stayed held', () => {
    let state = play(nearFight(), [PUNCH]);
    state = play(
      state,
      Array.from({ length: PUNCH_TOTAL_TICKS }, () => PARRY),
    );
    expect(state.fighters[1].action).toBe('block');
    expect(state.fighters[1].perfectWindow).toBe(false);
  });
});

describe('re-press lockout', () => {
  /** Plays scripted inputs per tick index and collects events. */
  function script(
    inputs: (tick: number) => [InputFrame, InputFrame],
    ticks: number,
  ): { state: MatchState; events: GameEvent[] } {
    let state = nearFight();
    const events: GameEvent[] = [];
    for (let tick = 0; tick < ticks; tick++) {
      state = stepMatch(state, inputs(tick));
      events.push(...state.events);
    }
    return { state, events };
  }

  it('gives no perfect block to a mashed parry', () => {
    const { state, events } = script(
      (tick) => [tick === KICK_PRESS_TICK ? KICK : NO_INPUT, tick % 3 === 0 ? NO_INPUT : PARRY],
      KICK_HIT_TICK + 1,
    );
    expect(events.some((event) => event.type === 'perfectBlock')).toBe(false);
    expect(events.some((event) => event.type === 'block')).toBe(true);
    expect(state.fighters[1].health).toBe(FIGHT_HEALTH - 15);
  });

  it('lets a timed re-press after a perfect block be perfect again within the lockout', () => {
    const firstHit = KICK_HIT_TICK;
    const secondPunch = firstHit + PERFECT_STUN_TICKS;
    const repress = secondPunch + PUNCH_MOVE.startup - REPRESS_LEAD;
    const { events } = script(
      (tick) => [
        tick === KICK_PRESS_TICK ? KICK : tick === secondPunch ? PUNCH : NO_INPUT,
        tick === firstHit || tick >= repress ? PARRY : NO_INPUT,
      ],
      secondPunch + PUNCH_MOVE.startup + 1,
    );
    expect(repress - firstHit).toBeLessThan(PARRY_REPRESS_LOCKOUT_TICKS);
    expect(events.filter((event) => event.type === 'perfectBlock')).toHaveLength(2);
  });

  it('still earns a perfect block from a clean state at the 8 versus 9 boundary', () => {
    const perfect = kickIntoParry(PERFECT_BLOCK_WINDOW_TICKS);
    const normal = kickIntoParry(PERFECT_BLOCK_WINDOW_TICKS + 1);
    expect(perfect.events.some((event) => event.type === 'perfectBlock')).toBe(true);
    expect(normal.events.some((event) => event.type === 'perfectBlock')).toBe(false);
  });
});

describe('resolveDefense', () => {
  const def = getFighterDef('cyber');
  const finisher = getMove('cyber_finisher_a');

  /** A defender in the given action with the given parry timing. */
  function defender(action: FighterAction, parryHeldTicks: number): FighterState {
    return {
      ...fighterOf('cyber', NEAR_DEFENDER_X, -1),
      action,
      parryHeldTicks,
      perfectWindow: parryHeldTicks <= PERFECT_BLOCK_WINDOW_TICKS,
    };
  }

  it.each([
    ['idle', 0, false, 'hit'],
    ['hitstun', 0, false, 'hit'],
    ['guardBroken', 0, false, 'hit'],
    ['block', PERFECT_BLOCK_WINDOW_TICKS + 1, false, 'block'],
    ['blockstun', PERFECT_BLOCK_WINDOW_TICKS + 1, false, 'block'],
    ['block', PERFECT_BLOCK_WINDOW_TICKS, false, 'perfect'],
    ['block', 0, false, 'perfect'],
    ['block', PERFECT_BLOCK_WINDOW_TICKS + 1, true, 'guardBreak'],
    ['blockstun', PERFECT_BLOCK_WINDOW_TICKS + 1, true, 'guardBreak'],
    ['block', 0, true, 'perfect'],
    ['idle', 0, true, 'hit'],
  ] as [FighterAction, number, boolean, string][])(
    'defender %s held %i with guardBreak=%s gives %s',
    (action, held, breaks, expected) => {
      const move = breaks ? finisher : PUNCH_MOVE;
      expect(resolveDefense(move, defender(action, held), def)).toBe(expected);
    },
  );
});

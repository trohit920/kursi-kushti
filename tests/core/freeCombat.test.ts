/** Fighting off-axis: fixed attack directions, floor boxes, sidesteps and knockback. */

import { describe, expect, it } from 'vitest';
import {
  ARENA_DEPTH,
  ARENA_WIDTH,
  CHAIN_LUNGE_KNOCKBACK,
  CHAIN_WINDOW_TICKS,
  FIGHTER_HALF_WIDTH,
  HIT_HALF_DEPTH,
  SPECIAL_MAX,
  SPECIAL_ZONE_HALF_DEPTH,
  SUPER_MAX,
} from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import { createMatch, stepMatch } from '../../src/core/match';
import {
  type AttackButton,
  type FighterState,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';
import { run, skipIntro } from './helpers';

const SEED = 42;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const KICK: InputFrame = { ...NO_INPUT, kick: true };
const SPECIAL: InputFrame = { ...NO_INPUT, special: true };
const SUPER: InputFrame = { ...NO_INPUT, super: true };
const DOWN: InputFrame = { ...NO_INPUT, down: true };
const IDLE: [InputFrame, InputFrame] = [NO_INPUT, NO_INPUT];
const SETTLE_TICKS = 60;
const HEALTH = 3000;
const FAST_WALK_SPEED = 24;
const DIAGONAL_GAP = 100;
const PERFECT_WINDOW_PASSED = 20;
const WALK_INTO_DEPTH_TICKS = 20;

/** Fight with full meters and no shield, the fighters at the given floor positions. */
function fightAt(
  [x0, z0]: [number, number],
  [x1, z1]: [number, number],
  ids: [string, string] = ['mody', 'cyber'],
): MatchState {
  const state = skipIntro(createMatch({ fighterIds: ids, seed: SEED }));
  for (const fighter of state.fighters) {
    fighter.passive.shieldHp = 0;
    fighter.special = SPECIAL_MAX;
    fighter.super = SUPER_MAX;
  }
  state.fighters[0].x = x0;
  state.fighters[0].z = z0;
  state.fighters[1].x = x1;
  state.fighters[1].z = z1;
  return state;
}

/** Fighter 0 presses a button on tick 0; fighter 1 plays the given input every tick. */
function pressAndPlay(start: MatchState, button: InputFrame, other: InputFrame, ticks: number) {
  let state = start;
  for (let tick = 0; tick < ticks; tick++) {
    state = stepMatch(state, [tick === 0 ? button : NO_INPUT, other]);
  }
  return state;
}

describe('melee on the floor', () => {
  it('lands along the diagonal it was aimed down', () => {
    const start = fightAt([500, 450], [500 + DIAGONAL_GAP, 450 + DIAGONAL_GAP]);
    const state = pressAndPlay(start, PUNCH, NO_INPUT, 7);
    expect(state.fighters[1].health).toBe(HEALTH - getMove('punch').damage);
  });

  it('reaches the same forward distance whatever the angle, within rounding', () => {
    const reach = getMove('punch').reach + FIGHTER_HALF_WIDTH;
    const hitsAtRange = (range: number): boolean => {
      const offset = Math.trunc((range * 600) / 1000);
      const depth = Math.trunc((range * 800) / 1000);
      const start = fightAt([500, 100], [500 + offset, 100 + depth]);
      return pressAndPlay(start, PUNCH, NO_INPUT, 7).fighters[1].health < HEALTH;
    };
    expect(hitsAtRange(reach - 5)).toBe(true);
    expect(hitsAtRange(reach + 5)).toBe(false);
  });

  it('covers the lateral half-depth of the box and no more', () => {
    const edge = HIT_HALF_DEPTH + FIGHTER_HALF_WIDTH;
    const attackThenMove = (lateral: number): number => {
      const start = fightAt([500, 450], [600, 450]);
      const pressed = stepMatch(start, [PUNCH, NO_INPUT]);
      pressed.fighters[1].z = 450 + lateral;
      return run(pressed, IDLE, 7).fighters[1].health;
    };
    expect(attackThenMove(edge - 1)).toBeLessThan(HEALTH);
    expect(attackThenMove(edge)).toBe(HEALTH);
  });

  it('still respects the height check', () => {
    const start = fightAt([500, 450], [570, 500]);
    start.fighters[1].y = 200;
    start.fighters[1].grounded = false;
    start.fighters[1].velocityY = 0;
    const pressed = stepMatch(start, [PUNCH, NO_INPUT]);
    pressed.fighters[1].y = 200;
    const hit = run(pressed, IDLE, 3);
    expect(hit.fighters[1].health).toBe(HEALTH);
  });

  it('records a trade at any angle, whatever the seat order', () => {
    const start = fightAt([500, 450], [570, 520]);
    const trade = run(start, [PUNCH, PUNCH], 6);
    expect(trade.fighters.map((fighter) => fighter.health)).toEqual([
      HEALTH - getMove('punch').damage,
      HEALTH - getMove('punch').damage,
    ]);
    expect(trade.fighters[0].knockbackX).toBeLessThan(0);
    expect(trade.fighters[0].knockbackZ).toBeLessThan(0);
    expect(trade.fighters[1].knockbackX).toBeGreaterThan(0);
    expect(trade.fighters[1].knockbackZ).toBeGreaterThan(0);
  });
});

describe('sidestepping', () => {
  /** Health fighter 1 keeps when it walks down from dead-on as fighter 0 presses the button. */
  function afterSidestep(
    ids: [string, string],
    gap: number,
    button: InputFrame,
    chain: AttackButton[] = [],
  ): number {
    const start = fightAt([500, 450], [500 + gap, 450], ids);
    start.fighters[0].chain = chain;
    start.fighters[0].chainTicksLeft = CHAIN_WINDOW_TICKS;
    return pressAndPlay(start, button, DOWN, SETTLE_TICKS).fighters[1].health;
  }

  it('cannot sidestep a punch: 6 ticks at speed 6 is 36 of the 75 needed', () => {
    expect(afterSidestep(['mody', 'cyber'], 100, PUNCH)).toBe(HEALTH - getMove('punch').damage);
    expect(afterSidestep(['mody', 'rahool'], 100, PUNCH)).toBeLessThan(
      getFighterDef('rahool').maxHealth,
    );
  });

  it('sidesteps a kick only at the outer range, sooner for a fast fighter', () => {
    const kick = getMove('kick').damage;
    expect(afterSidestep(['mody', 'cyber'], 165, KICK)).toBe(HEALTH - kick);
    expect(afterSidestep(['mody', 'cyber'], 166, KICK)).toBe(HEALTH);
    const fastHealth = getFighterDef('rahool').maxHealth;
    expect(afterSidestep(['mody', 'rahool'], 120, KICK)).toBeLessThan(fastHealth);
    expect(afterSidestep(['mody', 'rahool'], 158, KICK)).toBeLessThan(fastHealth);
    expect(afterSidestep(['mody', 'rahool'], 159, KICK)).toBe(fastHealth);
  });

  it('sidesteps a chain finisher only beyond its lunge: from 254 at speed 6', () => {
    const chain: AttackButton[] = ['punch', 'punch'];
    const finisher = getMove('mody_finisher_a').damage;
    expect(afterSidestep(['mody', 'cyber'], 120, KICK, chain)).toBeLessThan(HEALTH);
    expect(afterSidestep(['mody', 'cyber'], 253, KICK, chain)).toBe(HEALTH - finisher);
    expect(afterSidestep(['mody', 'cyber'], 254, KICK, chain)).toBe(HEALTH);
  });

  it('walks a normal fighter out of a startup 30 special on the depth axis', () => {
    const start = fightAt([500, 450], [800, 450]);
    const move = getMove('mody_special');
    const total = move.startup + move.active + 2;
    expect(move.startup).toBe(30);
    expect(getFighterDef('cyber').walkSpeed).toBe(6);
    const stood = pressAndPlay(start, SPECIAL, NO_INPUT, total);
    expect(stood.fighters[1].health).toBe(HEALTH - move.damage);
    const stepped = pressAndPlay(start, SPECIAL, DOWN, total);
    expect(stepped.fighters[1].health).toBe(HEALTH);
  });

  it('does not track a defender who walks off the line of a fixed attack', () => {
    const start = fightAt([700, 450], [800, 450]);
    const pressed = stepMatch(start, [KICK, NO_INPUT]);
    pressed.fighters[1].z = 450 + HIT_HALF_DEPTH + FIGHTER_HALF_WIDTH + 1;
    const after = run(pressed, IDLE, 15);
    expect(after.fighters[1].health).toBe(HEALTH);
    expect(after.fighters[0].attack?.connected ?? false).toBe(false);
  });

  it('walks a normal fighter out of a super on the depth axis', () => {
    const start = fightAt([500, 450], [800, 450]);
    const total = getMove('mody_super').startup + getMove('mody_super').active + 2;
    const stood = pressAndPlay(start, SUPER, NO_INPUT, total);
    expect(stood.fighters[1].health).toBeLessThan(HEALTH);
    const stepped = pressAndPlay(start, SUPER, DOWN, total);
    expect(stepped.fighters[1].health).toBe(HEALTH);
  });

  it('walks a normal fighter out of a slow special on the depth axis', () => {
    const start = fightAt([500, 450], [800, 450], ['cockroach', 'mody']);
    const move = getMove('cockroach_special');
    const total = move.startup + move.active + 2;
    const stood = pressAndPlay(start, SPECIAL, NO_INPUT, total);
    expect(stood.fighters[1].health).toBeLessThan(HEALTH);
    const stepped = pressAndPlay(start, SPECIAL, DOWN, total);
    expect(stepped.fighters[1].health).toBe(HEALTH);
    expect(stepped.fighters[1].z - 450).toBeGreaterThan(
      SPECIAL_ZONE_HALF_DEPTH + FIGHTER_HALF_WIDTH,
    );
  });
});

describe('a fixed direction on a shared depth', () => {
  /** A match where fighter 1 is quick enough to run past fighter 0 during a punch's startup. */
  function crossing(): MatchState {
    const quick = { ...getFighterDef('cyber'), walkSpeed: FAST_WALK_SPEED };
    const defs: [typeof quick, typeof quick] = [getFighterDef('mody'), quick];
    const state = skipIntro(createMatch({ fighterIds: ['mody', 'cyber'], seed: SEED, defs }));
    state.fighters[1].passive.shieldHp = 0;
    state.fighters[0].x = 500;
    state.fighters[1].x = 501;
    state.fighters[1].y = 100;
    state.fighters[1].velocityY = 1;
    state.fighters[1].grounded = false;
    return state;
  }

  it('does not turn a started attack around when the opponent crosses over', () => {
    const left: InputFrame = { ...NO_INPUT, left: true };
    const state = pressAndPlay(crossing(), PUNCH, left, getMove('punch').startup + 2);
    expect(state.fighters[1].x).toBeLessThan(500 - FIGHTER_HALF_WIDTH);
    expect(state.fighters[0].attack?.dirX).toBe(1000);
    expect(state.fighters[0].facing).toBe(1);
    expect(state.fighters[1].health).toBe(HEALTH);
  });
});

describe('zones as oriented boxes', () => {
  it('fixes origin, direction and extents at the start of the move', () => {
    const start = fightAt([500, 100], [800, 500]);
    const next = stepMatch(start, [SPECIAL, NO_INPUT]);
    const zone = getMove('mody_special').zone;
    expect(next.telegraphs[0]).toMatchObject({
      originX: 500,
      originZ: 100,
      dirX: 600,
      dirZ: 800,
      near: zone?.offset,
      far: (zone?.offset ?? 0) + (zone?.width ?? 0),
      halfDepth: SPECIAL_ZONE_HALF_DEPTH,
    });
  });

  it('lands off-axis along that direction', () => {
    const start = fightAt([500, 100], [680, 340]);
    const move = getMove('mody_special');
    const state = pressAndPlay(start, SPECIAL, NO_INPUT, move.startup + move.active + 2);
    expect(state.fighters[1].health).toBe(HEALTH - move.damage);
  });

  it('keeps the warning x span around the box, for the side-view render', () => {
    const next = stepMatch(fightAt([500, 450], [800, 450]), [SPECIAL, NO_INPUT]);
    expect(next.telegraphs[0]).toMatchObject({ x0: 540, x1: 840 });
    const angled = stepMatch(fightAt([500, 100], [800, 500]), [SPECIAL, NO_INPUT]);
    const telegraph = angled.telegraphs[0];
    expect(telegraph?.x0).toBe(500 + 24 - 44);
    expect(telegraph?.x1).toBe(500 + 204 + 44);
  });

  it('is equally fair at a wall: same relative placement, same outcome, on both axes', () => {
    const move = getMove('mody_special');
    const ticks = move.startup + move.active + 2;
    const outcome = (attacker: [number, number], defender: [number, number]): number =>
      pressAndPlay(fightAt(attacker, defender), SPECIAL, NO_INPUT, ticks).fighters[1].health;
    const open = outcome([700, 450], [800, 450]);
    expect(outcome([1400, 450], [1500, 450])).toBe(open);
    expect(outcome([100, 450], [40, 450])).toBe(HEALTH - move.damage);
    expect(outcome([1500, 450], [1560, 450])).toBe(HEALTH - move.damage);
    const nearBack = outcome([800, 60], [800, 200]);
    const nearFront = outcome([800, ARENA_DEPTH - 60], [800, ARENA_DEPTH - 200]);
    expect(nearBack).toBe(HEALTH - move.damage);
    expect(nearFront).toBe(nearBack);
    const inCorner = outcome([160, 160], [40, 40]);
    const otherCorner = outcome(
      [ARENA_WIDTH - 160, ARENA_DEPTH - 160],
      [ARENA_WIDTH - 40, ARENA_DEPTH - 40],
    );
    expect(inCorner).toBe(HEALTH - move.damage);
    expect(otherCorner).toBe(inCorner);
  });
});

describe('knockback', () => {
  /** Places a defender down a line from the attacker, kicks and lets the push play out. */
  function kickedAlong(
    attacker: [number, number],
    defender: [number, number],
  ): { before: FighterState; after: FighterState } {
    const start = fightAt(attacker, defender);
    const before = start.fighters[1];
    const after = pressAndPlay(start, KICK, NO_INPUT, SETTLE_TICKS).fighters[1];
    return { before, after };
  }

  const KICK_TRAVEL = (getMove('kick').knockback * (getMove('kick').knockback + 1)) / 2;

  it('travels along the attack direction with today distance, within integer rounding', () => {
    const { before, after } = kickedAlong([500, 100], [560, 180]);
    const movedX = after.x - before.x;
    const movedZ = after.z - before.z;
    expect(Math.abs(movedX - Math.trunc((KICK_TRAVEL * 600) / 1000))).toBeLessThanOrEqual(1);
    expect(Math.abs(movedZ - Math.trunc((KICK_TRAVEL * 800) / 1000))).toBeLessThanOrEqual(1);
    expect(Math.abs(Math.hypot(movedX, movedZ) - KICK_TRAVEL)).toBeLessThanOrEqual(2);
  });

  it('decays both axes to exactly zero together', () => {
    const start = fightAt([500, 100], [560, 180]);
    const hit = pressAndPlay(start, KICK, NO_INPUT, getMove('kick').startup + 1);
    const defender = hit.fighters[1];
    expect(defender.knockbackSpeed).toBe(getMove('kick').knockback);
    const settled = run(hit, IDLE, getMove('kick').knockback).fighters[1];
    expect(settled.knockbackX).toBe(0);
    expect(settled.knockbackZ).toBe(0);
    expect(settled.knockbackSpeed).toBe(0);
  });

  it('never moves faster along the line than the speed it decays from', () => {
    let state = pressAndPlay(fightAt([500, 100], [560, 180]), KICK, NO_INPUT, 9);
    while (state.fighters[1].knockbackSpeed > 0) {
      const { knockbackX, knockbackZ, knockbackSpeed } = state.fighters[1];
      expect(Math.hypot(knockbackX, knockbackZ)).toBeLessThanOrEqual(knockbackSpeed + 2);
      state = stepMatch(state, IDLE);
    }
  });

  it('stops at the depth wall while the x part carries on, and the other way round', () => {
    const wallZ = ARENA_DEPTH - FIGHTER_HALF_WIDTH;
    const depthWall = kickedAlong([700, wallZ - 60], [760, wallZ - 2]);
    expect(depthWall.after.z).toBe(wallZ);
    expect(depthWall.after.x).toBeGreaterThan(depthWall.before.x + 20);
    expect(depthWall.after.knockbackSpeed).toBe(0);
    const wallX = ARENA_WIDTH - FIGHTER_HALF_WIDTH;
    const sideWall = kickedAlong([wallX - 60, 400], [wallX - 2, 460]);
    expect(sideWall.after.x).toBe(wallX);
    expect(sideWall.after.z).toBeGreaterThan(sideWall.before.z + 20);
  });

  it('stops dead in a corner', () => {
    const wallX = ARENA_WIDTH - FIGHTER_HALF_WIDTH;
    const wallZ = ARENA_DEPTH - FIGHTER_HALF_WIDTH;
    const { after } = kickedAlong([wallX - 70, wallZ - 70], [wallX - 2, wallZ - 2]);
    expect([after.x, after.z, after.knockbackSpeed]).toEqual([wallX, wallZ, 0]);
  });

  it('blocks push half as far along the same line', () => {
    const parry: InputFrame = { ...NO_INPUT, parry: true };
    let state = run(fightAt([500, 100], [560, 180]), [NO_INPUT, parry], PERFECT_WINDOW_PASSED);
    for (let tick = 0; tick < SETTLE_TICKS; tick++) {
      state = stepMatch(state, [tick === 0 ? KICK : NO_INPUT, parry]);
    }
    expect(state.fighters[1].health).toBeLessThan(HEALTH);
    const halfSpeed = Math.trunc(getMove('kick').knockback / 2);
    const travel = (halfSpeed * (halfSpeed + 1)) / 2;
    const movedX = state.fighters[1].x - 560;
    const movedZ = state.fighters[1].z - 180;
    expect(Math.abs(movedX - Math.trunc((travel * 600) / 1000))).toBeLessThanOrEqual(1);
    expect(Math.abs(movedZ - Math.trunc((travel * 800) / 1000))).toBeLessThanOrEqual(1);
  });
});

describe('knockback of a zone hit', () => {
  const MOVE = getMove('mody_super');
  const TO_ACTIVE = MOVE.startup + 1;
  const TRAVEL = (MOVE.knockback * (MOVE.knockback + 1)) / 2;

  it('pushes along the zone direction when the zone crosses depth', () => {
    const start = fightAt([500, 100], [680, 340]);
    const state = pressAndPlay(start, SUPER, NO_INPUT, TO_ACTIVE + SETTLE_TICKS).fighters[1];
    expect(state.health).toBeLessThan(HEALTH);
    expect(Math.abs(state.x - 680 - Math.trunc((TRAVEL * 600) / 1000))).toBeLessThanOrEqual(1);
    expect(Math.abs(state.z - 340 - Math.trunc((TRAVEL * 800) / 1000))).toBeLessThanOrEqual(1);
  });

  it('follows the zone, not the line to where the defender has walked in depth', () => {
    let state = fightAt([500, 450], [800, 450]);
    for (let tick = 0; tick < TO_ACTIVE; tick++) {
      const walk = tick < WALK_INTO_DEPTH_TICKS ? DOWN : NO_INPUT;
      state = stepMatch(state, [tick === 0 ? SUPER : NO_INPUT, walk]);
    }
    const defender = state.fighters[1];
    expect(defender.z).toBe(450 + WALK_INTO_DEPTH_TICKS * 6);
    expect(defender.health).toBeLessThan(HEALTH);
    expect([defender.knockbackDirX, defender.knockbackDirZ]).toEqual([1000, 0]);
    const settled = run(state, IDLE, SETTLE_TICKS).fighters[1];
    expect(settled.z).toBe(defender.z);
    expect(settled.x).toBe(defender.x + TRAVEL);
  });

  it('keeps its direction when the defender crosses behind the attacker', () => {
    const pressed = stepMatch(fightAt([500, 450], [800, 450]), [SUPER, NO_INPUT]);
    pressed.fighters[1].x = 420;
    const hit = run(pressed, IDLE, MOVE.startup).fighters[1];
    expect(hit.health).toBeLessThan(HEALTH);
    expect([hit.knockbackDirX, hit.knockbackDirZ]).toEqual([1000, 0]);
  });
});

describe('hit and block events', () => {
  it('carry the depth of the defender', () => {
    const start = fightAt([500, 300], [560, 380]);
    const hit = pressAndPlay(start, PUNCH, NO_INPUT, getMove('punch').startup + 1);
    expect(hit.events.find((event) => event.type === 'hit')).toMatchObject({ z: 380 });
    const parry: InputFrame = { ...NO_INPUT, parry: true };
    const guarded = run(fightAt([500, 300], [560, 380]), [NO_INPUT, parry], PERFECT_WINDOW_PASSED);
    const blocked = pressAndPlay(guarded, PUNCH, parry, getMove('punch').startup + 1);
    expect(blocked.events.find((event) => event.type === 'block')).toMatchObject({ z: 380 });
  });
});

describe('chains off-axis', () => {
  it('recomputes the direction at each step and lunges along it', () => {
    let state = fightAt([500, 100], [560, 180]);
    state = stepMatch(state, [PUNCH, NO_INPUT]);
    for (let tick = 0; tick < 6; tick++) state = stepMatch(state, IDLE);
    expect(state.fighters[0].attack?.connected).toBe(true);
    const before = state.fighters[0];
    const { x: defenderX, z: defenderZ } = state.fighters[1];
    state = stepMatch(state, [PUNCH, NO_INPUT]);
    state = run(state, IDLE, 2);
    const follow = state.fighters[0];
    expect(follow.chain).toHaveLength(2);
    expect(follow.attack?.frame).toBeLessThan(getMove('punch').startup);
    expect(follow.x).toBeGreaterThan(before.x);
    expect(follow.z).toBeGreaterThan(before.z);
    const expectedLength = Math.hypot(defenderX - before.x, defenderZ - before.z);
    expect(follow.attack?.dirX).toBe(Math.trunc(((defenderX - before.x) * 1000) / expectedLength));
    expect(follow.knockbackSpeed).toBeLessThan(CHAIN_LUNGE_KNOCKBACK);
  });

  it('lands all three hits of a signature chain at an angle', () => {
    const buttons = [PUNCH, PUNCH, KICK];
    let state = fightAt([500, 100], [548, 164]);
    let next = 1;
    const moves: string[] = [];
    state = stepMatch(state, [buttons[0] ?? NO_INPUT, NO_INPUT]);
    for (let tick = 0; tick < 80; tick++) {
      const fighter = state.fighters[0];
      const button = buttons[next];
      const ready =
        fighter.attack?.connected === true &&
        fighter.chain.length === next &&
        button !== undefined &&
        !fighter.previousInput.punch &&
        !fighter.previousInput.kick;
      if (ready) next += 1;
      state = stepMatch(state, [ready && button !== undefined ? button : NO_INPUT, NO_INPUT]);
      for (const event of state.events) if (event.type === 'hit') moves.push(event.moveId);
    }
    expect(moves).toEqual(['punch', 'punch', 'mody_finisher_a']);
  });
});

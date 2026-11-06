import { describe, expect, it } from 'vitest';
import {
  ARMOR_COOLDOWN_TICKS,
  FAMILY_SEAT_HEALTH,
  MAX_HEALTH,
  PERFECT_BLOCK_WINDOW_TICKS,
  PERFECT_SUPER_BONUS,
  RED_TAPE_SLOW_TICKS,
  ROUND_END_TICKS,
} from '../../src/core/constants';
import { getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import { resolveDefense } from '../../src/core/guard';
import { createMatch, stepMatch } from '../../src/core/match';
import { applyIncoming, outgoingDamage, tickPassive } from '../../src/core/passives';
import { createFighter } from '../../src/core/rounds';
import {
  type FighterState,
  type GameEvent,
  type InputFrame,
  type MatchState,
  NO_INPUT,
} from '../../src/core/types';
import { ROSTER_IDS, run, skipIntro } from './helpers';

const SEED = 42;
const PUNCH: InputFrame = { ...NO_INPUT, punch: true };
const KICK: InputFrame = { ...NO_INPUT, kick: true };
const PARRY: InputFrame = { ...NO_INPUT, parry: true };
const WALK_RIGHT: InputFrame = { ...NO_INPUT, right: true };
const GAP = 80;
const CENTRE = 800;
const SETTLE_TICKS = 30;
const KICK_PRESS_TICK = 12;
const KICK_STARTUP = 8;
const PUNCH_DAMAGE = 40;
const KICK_CHIP = 15;
const WALK_TICKS = 10;
const GUARD_PREROLL_TICKS = 20;
const BASE_WALK = 6;
const SLOWED_WALK = 4;
const HOME_BONUS_DAMAGE = 48;
const THICK_SKIN_DAMAGE = 34;
const HOSTEL_HEALTH = Math.trunc((MAX_HEALTH * 9) / 10);
const LEFT_HOME_X = 700;
const MID_X = 800;
const RIGHT_HOME_X = 900;
const RETAKE_WINDOW = 14;
const RETAKE_BONUS = 500;
const RETAKE_IDS = ['palti', 'maya'];
const ALL_OTHER_IDS = ROSTER_IDS.filter((id) => !RETAKE_IDS.includes(id));

/** Fight-phase match with fighters 0 and 1 placed GAP apart around the given centre. */
function placed(ids: [string, string], centre = CENTRE): MatchState {
  const start = skipIntro(createMatch({ fighterIds: ids, seed: SEED }));
  start.fighters[0].x = centre - GAP / 2;
  start.fighters[1].x = centre + GAP / 2;
  return start;
}

/** Plays one press by `attacker` then a settle period; returns the final state and all events. */
function strike(
  start: MatchState,
  attacker: 0 | 1,
  button: InputFrame,
  defense: InputFrame = NO_INPUT,
): { state: MatchState; events: GameEvent[] } {
  let state = start;
  const events: GameEvent[] = [];
  for (let i = 0; i < SETTLE_TICKS; i++) {
    const press = i === 0 ? button : NO_INPUT;
    state = stepMatch(state, attacker === 0 ? [press, defense] : [defense, press]);
    events.push(...state.events);
  }
  return { state, events };
}

/** Lets fighter 1 raise a parry well before any hit, so a later hit is a normal block. */
function guarding(start: MatchState): MatchState {
  return run(start, [NO_INPUT, PARRY], GUARD_PREROLL_TICKS);
}

/** Damage values of every landed (unblocked) hit event. */
function hitDamages(events: GameEvent[]): number[] {
  return events.flatMap((event) => (event.type === 'hit' ? [event.damage] : []));
}

/** Copy of a fighter with some passive fields replaced. */
function withPassive(fighter: FighterState, patch: Partial<FighterState['passive']>): FighterState {
  return { ...fighter, passive: { ...fighter.passive, ...patch } };
}

describe('roster tuning values', () => {
  it.each([
    ['mody', 'onARoll', 6],
    ['tez', 'onARoll', 6],
    ['cyber', 'firewallPatch', 6],
    ['khargosh', 'thickSkin', 5],
    ['autobhau', 'thickSkin', 5],
    ['cockroach', 'familySeat', 6],
    ['shaw', 'homeTurf', 6],
    ['akhil', 'homeTurf', 6],
    ['anna', 'homeTurf', 6],
    ['kejri', 'redTape', 6],
    ['camera', 'redTape', 6],
    ['rahool', 'hostelHustle', 7],
    ['palti', 'retake', 6],
    ['maya', 'retake', 6],
  ])('%s has passive %s and walk speed %i', (id, passive, walkSpeed) => {
    const def = getFighterDef(id);
    expect(def.passive).toBe(passive);
    expect(def.walkSpeed).toBe(walkSpeed);
  });

  it('gives Hostel Hustle faster special recharge and 90 percent health', () => {
    const def = getFighterDef('rahool');
    expect(def.specialRecharge).toBe(3);
    expect(def.maxHealth).toBe(HOSTEL_HEALTH);
    expect(getFighterDef('mody').specialRecharge).toBe(2);
  });

  it.each(RETAKE_IDS)(
    'gives %s a 14 tick window and a 500 super bonus; others keep 8 and 250',
    (id) => {
      const retake = getFighterDef(id);
      expect([retake.perfectWindowTicks, retake.perfectSuperBonus]).toEqual([
        RETAKE_WINDOW,
        RETAKE_BONUS,
      ]);
      for (const id of ALL_OTHER_IDS) {
        const def = getFighterDef(id);
        expect([def.perfectWindowTicks, def.perfectSuperBonus]).toEqual([
          PERFECT_BLOCK_WINDOW_TICKS,
          PERFECT_SUPER_BONUS,
        ]);
      }
    },
  );
});

describe('Thick Skin', () => {
  const strong = (): FighterState => createFighter('khargosh', 1100, -1);

  it('takes 15 percent less damage, truncated, and keeps its action on the first hit', () => {
    const first = applyIncoming(strong(), 100);
    expect(first.damage).toBe(85);
    expect(first.flinch).toBe(false);
    expect(first.fighter.passive.armorCooldown).toBe(ARMOR_COOLDOWN_TICKS);
    expect(applyIncoming(strong(), PUNCH_DAMAGE).damage).toBe(THICK_SKIN_DAMAGE);
  });

  it('flinches while the armour recharges and is armoured again after 360 ticks', () => {
    let fighter = applyIncoming(strong(), PUNCH_DAMAGE).fighter;
    expect(applyIncoming(fighter, PUNCH_DAMAGE).flinch).toBe(true);
    for (let i = 0; i < ARMOR_COOLDOWN_TICKS - 1; i++) fighter = tickPassive(fighter);
    expect(fighter.passive.armorCooldown).toBe(1);
    expect(applyIncoming(fighter, PUNCH_DAMAGE).flinch).toBe(true);
    fighter = tickPassive(fighter);
    expect(fighter.passive.armorCooldown).toBe(0);
    expect(applyIncoming(fighter, PUNCH_DAMAGE).flinch).toBe(false);
  });

  it('does not spend the armour on chip damage from a block', () => {
    const result = applyIncoming(strong(), KICK_CHIP, true);
    expect(result.flinch).toBe(true);
    expect(result.fighter.passive.armorCooldown).toBe(0);
  });

  it('keeps flinching for fighters without armour', () => {
    const result = applyIncoming(createFighter('cockroach', 1100, -1), PUNCH_DAMAGE);
    expect(result.flinch).toBe(true);
    expect(result.damage).toBe(PUNCH_DAMAGE);
  });

  it('takes damage with no shield, no hitstun and no knockback from a real punch', () => {
    const { state, events } = strike(placed(['mody', 'khargosh']), 0, PUNCH);
    const defender = state.fighters[1];
    expect(hitDamages(events)).toEqual([PUNCH_DAMAGE]);
    expect(defender.passive.shieldHp).toBe(0);
    expect(defender.health).toBe(defender.maxHealth - THICK_SKIN_DAMAGE);
    expect(defender.action).not.toBe('hitstun');
    expect(defender.x).toBe(CENTRE + GAP / 2);
    expect(events).toContainEqual({ type: 'passive', player: 1, passive: 'thickSkin' });
  });

  it('flinches on a second punch inside the cooldown and is armoured again after it', () => {
    const first = strike(placed(['rahool', 'khargosh']), 0, PUNCH).state;
    expect(first.fighters[1].passive.armorCooldown).toBeGreaterThan(0);
    const second = strike(first, 0, PUNCH).state;
    expect(second.fighters[1].health).toBe(first.fighters[1].health - THICK_SKIN_DAMAGE);
    expect(second.fighters[1].x).toBeGreaterThan(first.fighters[1].x);
    const idle = run(second, [NO_INPUT, NO_INPUT], ARMOR_COOLDOWN_TICKS);
    expect(idle.fighters[1].passive.armorCooldown).toBe(0);
  });

  it('takes full reduced damage and stays blocking when a guard-break finisher lands on ready armour', () => {
    const start = guarding(placed(['mody', 'khargosh']));
    const finisher = getMove('mody_finisher_a');
    start.fighters[0].action = 'attack';
    start.fighters[0].attack = {
      moveId: finisher.id,
      frame: finisher.startup - 1,
      hasHit: false,
      connected: false,
    };
    const { state, events } = strike(start, 0, NO_INPUT, PARRY);
    const defender = state.fighters[1];
    expect(hitDamages(events)).toEqual([finisher.damage]);
    expect(defender.health).toBe(defender.maxHealth - Math.trunc((finisher.damage * 85) / 100));
    expect(defender.action).toBe('block');
    expect(events.some((event) => event.type === 'guardBreak')).toBe(false);
    expect(defender.passive.armorCooldown).toBeGreaterThan(0);
  });

  it('does not spend the armour on a blocked punch', () => {
    const blocked = strike(guarding(placed(['mody', 'khargosh'])), 0, PUNCH, PARRY);
    expect(blocked.events.some((event) => event.type === 'block')).toBe(true);
    expect(blocked.state.fighters[1].passive.armorCooldown).toBe(0);
  });
});

describe('Family Seat', () => {
  const heir = (health: number): FighterState => ({
    ...createFighter('cockroach', 1100, -1),
    health,
  });

  it.each([
    [40, 40],
    [20, 40],
    [1, 500],
  ])('survives a lethal hit at %i health taking %i and wakes at 450', (health, damage) => {
    const result = applyIncoming(heir(health), damage);
    expect(result.fighter.health).toBe(FAMILY_SEAT_HEALTH);
    expect(result.fighter.passive.usedFamilySeat).toBe(true);
    expect(result.flinch).toBe(true);
  });

  it('does not trigger on a hit that leaves health above zero', () => {
    const result = applyIncoming(heir(41), PUNCH_DAMAGE);
    expect(result.fighter.health).toBe(1);
    expect(result.fighter.passive.usedFamilySeat).toBe(false);
  });

  it('lets the second lethal hit through', () => {
    const saved = applyIncoming(heir(20), 40).fighter;
    const second = applyIncoming({ ...saved, health: 20 }, 40);
    expect(second.fighter.health).toBe(0);
  });

  it('saves a fighter from a lethal chip hit on a block', () => {
    let state = placed(['mody', 'cockroach']);
    state.fighters[1].health = 5;
    const events: GameEvent[] = [];
    for (let tick = 0; tick < KICK_PRESS_TICK + KICK_STARTUP + 4; tick++) {
      const press = tick === KICK_PRESS_TICK ? KICK : NO_INPUT;
      state = stepMatch(state, [press, PARRY]);
      events.push(...state.events);
    }
    expect(events.some((event) => event.type === 'block' && event.damage === KICK_CHIP)).toBe(true);
    expect(events.some((event) => event.type === 'ko')).toBe(false);
    expect(state.phase).toBe('fight');
    expect(state.fighters[1].health).toBe(FAMILY_SEAT_HEALTH);
    expect(state.fighters[1].passive.usedFamilySeat).toBe(true);
    expect(events).toContainEqual({ type: 'passive', player: 1, passive: 'familySeat' });
  });

  it('is spent for the whole match: a later lethal hit and a later round keep it spent', () => {
    const start = placed(['mody', 'cockroach']);
    start.fighters[1].health = 1;
    const saved = strike(start, 0, PUNCH).state;
    expect(saved.fighters[1].health).toBe(FAMILY_SEAT_HEALTH);
    saved.fighters[1].health = 1;
    const knocked = strike(saved, 0, PUNCH);
    expect(knocked.events).toContainEqual({ type: 'ko', fighter: 1 });
    expect(knocked.state.phase).toBe('roundEnd');
    const nextRound = run(knocked.state, [NO_INPUT, NO_INPUT], ROUND_END_TICKS);
    expect(nextRound.round).toBe(2);
    expect(nextRound.fighters[1].passive.usedFamilySeat).toBe(true);
    expect(nextRound.fighters[1].health).toBe(nextRound.fighters[1].maxHealth);
  });
});

describe('Home Turf', () => {
  const attackerAt = (x: number): FighterState => createFighter('shaw', x, 1);
  const foe = createFighter('mody', 0, -1);

  it.each([
    [0, LEFT_HOME_X, HOME_BONUS_DAMAGE],
    [0, MID_X - 1, HOME_BONUS_DAMAGE],
    [0, MID_X, PUNCH_DAMAGE],
    [0, RIGHT_HOME_X, PUNCH_DAMAGE],
    [1, RIGHT_HOME_X, HOME_BONUS_DAMAGE],
    [1, MID_X, HOME_BONUS_DAMAGE],
    [1, MID_X - 1, PUNCH_DAMAGE],
    [1, LEFT_HOME_X, PUNCH_DAMAGE],
  ] as [0 | 1, number, number][])('side %i at x %i turns 40 into %i', (side, x, expected) => {
    expect(outgoingDamage(attackerAt(x), foe, PUNCH_DAMAGE, side)).toBe(expected);
  });

  it('does not boost other fighters on a half that is home to a Home Turf fighter', () => {
    const other = createFighter('mody', LEFT_HOME_X, 1);
    expect(outgoingDamage(other, foe, PUNCH_DAMAGE, 0)).toBe(PUNCH_DAMAGE);
  });

  it('deals 48 on its home half in a real match and 40 on the far half', () => {
    const home = strike(placed(['shaw', 'mody'], LEFT_HOME_X), 0, PUNCH);
    expect(hitDamages(home.events)).toEqual([HOME_BONUS_DAMAGE]);
    const away = strike(placed(['shaw', 'mody'], RIGHT_HOME_X + GAP), 0, PUNCH);
    expect(hitDamages(away.events)).toEqual([PUNCH_DAMAGE]);
  });

  it('keeps the home half of side 1 on the right in a real match', () => {
    const home = strike(placed(['mody', 'shaw'], RIGHT_HOME_X + GAP), 1, PUNCH);
    expect(hitDamages(home.events)).toEqual([HOME_BONUS_DAMAGE]);
    const away = strike(placed(['mody', 'shaw'], LEFT_HOME_X - GAP), 1, PUNCH);
    expect(hitDamages(away.events)).toEqual([PUNCH_DAMAGE]);
  });
});

describe('Red Tape', () => {
  it('slows the target for 120 ticks after a landed hit', () => {
    const { state } = strike(placed(['kejri', 'mody']), 0, PUNCH);
    const left = state.fighters[1].passive.slowTicks;
    expect(left).toBeLessThan(RED_TAPE_SLOW_TICKS);
    expect(left).toBeGreaterThan(RED_TAPE_SLOW_TICKS - SETTLE_TICKS - 1);
  });

  it('slows a blocked connection too, but not a perfectly blocked one', () => {
    const blocked = strike(guarding(placed(['kejri', 'mody'])), 0, PUNCH, PARRY);
    expect(blocked.events.some((event) => event.type === 'block')).toBe(true);
    expect(blocked.state.fighters[1].passive.slowTicks).toBeGreaterThan(0);
    let perfect = placed(['kejri', 'mody']);
    const events: GameEvent[] = [];
    for (let tick = 0; tick < SETTLE_TICKS; tick++) {
      perfect = stepMatch(perfect, [tick === 0 ? PUNCH : NO_INPUT, tick >= 1 ? PARRY : NO_INPUT]);
      events.push(...perfect.events);
    }
    expect(events.some((event) => event.type === 'perfectBlock')).toBe(true);
    expect(perfect.fighters[1].passive.slowTicks).toBe(0);
  });

  it('cuts the walk of a slowed fighter by a third and restores it after 120 ticks', () => {
    const base = placed(['kejri', 'mody']);
    base.fighters[0].x = 100;
    base.fighters[1].x = 300;
    const slowed: MatchState = {
      ...base,
      fighters: [
        base.fighters[0],
        withPassive(base.fighters[1], { slowTicks: RED_TAPE_SLOW_TICKS }),
      ],
    };
    const before = base.fighters[1].x;
    const slowRun = run(slowed, [NO_INPUT, WALK_RIGHT], WALK_TICKS);
    expect(slowRun.fighters[1].x - before).toBe(SLOWED_WALK * WALK_TICKS);
    const normal = run(base, [NO_INPUT, WALK_RIGHT], WALK_TICKS);
    expect(normal.fighters[1].x - before).toBe(BASE_WALK * WALK_TICKS);
    const expired = run(slowed, [NO_INPUT, NO_INPUT], RED_TAPE_SLOW_TICKS);
    expect(expired.fighters[1].passive.slowTicks).toBe(0);
    const after = run(expired, [NO_INPUT, WALK_RIGHT], 1);
    expect(after.fighters[1].x - expired.fighters[1].x).toBe(BASE_WALK);
  });

  it('leaves knockback unchanged: the slow applies through walking only', () => {
    const plain = strike(placed(['mody', 'mody']), 0, PUNCH).state;
    const start = placed(['mody', 'mody']);
    start.fighters[1] = withPassive(start.fighters[1], { slowTicks: RED_TAPE_SLOW_TICKS });
    const slowed = strike(start, 0, PUNCH).state;
    expect(slowed.fighters[1].x).toBe(plain.fighters[1].x);
  });
});

describe('Retake', () => {
  const retaker = (held: number): FighterState => ({
    ...createFighter('palti', 1100, -1),
    action: 'block',
    parryHeldTicks: held,
    perfectWindow: true,
  });

  it.each([
    [0, 'perfect'],
    [9, 'perfect'],
    [RETAKE_WINDOW, 'perfect'],
    [RETAKE_WINDOW + 1, 'block'],
  ])('a Retake defender whose parry is %i ticks old gives %s', (held, expected) => {
    expect(resolveDefense(getMove('punch'), retaker(held), getFighterDef('palti'))).toBe(expected);
  });

  /** One kick by fighter 0 while fighter 1 presses parry `lead` ticks before impact. */
  function kickIntoParry(
    defenderId: string,
    lead: number,
  ): { state: MatchState; events: GameEvent[] } {
    let state = placed(['mody', defenderId]);
    const hitTick = KICK_PRESS_TICK + KICK_STARTUP;
    const events: GameEvent[] = [];
    for (let tick = 0; tick <= hitTick; tick++) {
      const attacker = tick === KICK_PRESS_TICK ? KICK : NO_INPUT;
      state = stepMatch(state, [attacker, tick >= hitTick - lead ? PARRY : NO_INPUT]);
      events.push(...state.events);
    }
    return { state, events };
  }

  it('perfect-blocks a parry pressed 14 ticks early and pays 500 super', () => {
    const { state, events } = kickIntoParry('palti', RETAKE_WINDOW);
    expect(events.some((event) => event.type === 'perfectBlock')).toBe(true);
    expect(state.fighters[1].super).toBe(RETAKE_BONUS);
  });

  it('only blocks normally when the parry is 15 ticks early', () => {
    const { events } = kickIntoParry('palti', RETAKE_WINDOW + 1);
    expect(events.some((event) => event.type === 'perfectBlock')).toBe(false);
  });

  it('keeps the 8 tick window and 250 super for other fighters', () => {
    const late = kickIntoParry('khargosh', PERFECT_BLOCK_WINDOW_TICKS + 1);
    expect(late.events.some((event) => event.type === 'perfectBlock')).toBe(false);
    const exact = kickIntoParry('khargosh', PERFECT_BLOCK_WINDOW_TICKS);
    expect(exact.state.fighters[1].super).toBe(PERFECT_SUPER_BONUS);
  });
});

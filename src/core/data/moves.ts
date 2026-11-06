/**
 * Static move definitions: the basic attacks and each of the 8 fighters' guard-breaking finishers.
 * Each fighter also has a zone-based special and super. Durations are in ticks and distances in world units.
 */

import type { MoveDef } from '../types';

const PUNCH: MoveDef = {
  id: 'punch',
  name: 'Punch',
  kind: 'light',
  startup: 5,
  active: 3,
  recovery: 8,
  damage: 40,
  hitstun: 14,
  blockstun: 8,
  reach: 110,
  knockback: 6,
  guardBreak: false,
  zone: null,
};

const KICK: MoveDef = {
  id: 'kick',
  name: 'Kick',
  kind: 'finisher',
  startup: 8,
  active: 4,
  recovery: 12,
  damage: 60,
  hitstun: 18,
  blockstun: 10,
  reach: 130,
  knockback: 10,
  guardBreak: false,
  zone: null,
};

/** Damage of a fighter's finishers, special and super. */
interface DamageTuning {
  finisher: number;
  special: number;
  super: number;
}

/** Damage every fighter without its own entry in DAMAGE_TUNING deals. */
const BASE_DAMAGE: DamageTuning = { finisher: 110, special: 120, super: 300 };

/**
 * Per-fighter damage, tuned by the balance test. Each fighter keeps the order
 * super > special > finisher > kick (60) > punch (40).
 */
const DAMAGE_TUNING: Readonly<Record<string, DamageTuning>> = {
  dumdaar: { finisher: 80, special: 90, super: 225 },
  canteen: { finisher: 130, special: 140, super: 340 },
  retake: { finisher: 120, special: 130, super: 320 },
};

/** Damage of a move of the given kind for the fighter whose id starts the move id. */
function damageOf(moveId: string, kind: keyof DamageTuning): number {
  const fighterId = moveId.split('_')[0] ?? '';
  return (DAMAGE_TUNING[fighterId] ?? BASE_DAMAGE)[kind];
}

/** Builds a guard-breaking finisher; every finisher shares the same timing, only damage is per fighter. */
function finisher(id: string, name: string): MoveDef {
  return {
    id,
    name,
    kind: 'finisher',
    startup: 10,
    active: 4,
    recovery: 16,
    damage: damageOf(id, 'finisher'),
    hitstun: 30,
    blockstun: 20,
    reach: 140,
    knockback: 18,
    guardBreak: true,
    zone: null,
  };
}

const FINISHERS: ReadonlyArray<readonly [string, string]> = [
  ['bhashan_finisher_a', 'Closing Speech'],
  ['bhashan_finisher_b', 'Walkout'],
  ['dashboard_finisher_a', 'Pie Chart'],
  ['dashboard_finisher_b', 'Final Slide'],
  ['dumdaar_finisher_a', 'Manifesto Slap'],
  ['dumdaar_finisher_b', 'Pothole Stomp'],
  ['chhote_finisher_a', 'Legacy Kick'],
  ['chhote_finisher_b', 'Family Photo'],
  ['ilaka_finisher_a', 'Ribbon Cutting'],
  ['ilaka_finisher_b', 'Toll Booth'],
  ['filebabu_finisher_a', 'Stamp of Approval'],
  ['filebabu_finisher_b', 'Red Tape Wrap'],
  ['canteen_finisher_a', 'Tray Bash'],
  ['canteen_finisher_b', 'Proxy Attendance'],
  ['retake_finisher_a', 'Dramatic Pause'],
  ['retake_finisher_b', 'Directors Cut'],
];

/** Builds a special or super that lands on a floor zone fixed at the start of the move. */
function zoneMove(
  id: string,
  name: string,
  kind: 'special' | 'super',
  tuning: Pick<MoveDef, 'startup' | 'active' | 'recovery' | 'hitstun' | 'blockstun'> &
    Pick<MoveDef, 'knockback' | 'zone'>,
): MoveDef {
  return { id, name, kind, reach: 0, guardBreak: true, damage: damageOf(id, kind), ...tuning };
}

const SPECIAL_TUNING = {
  startup: 30,
  active: 6,
  recovery: 20,
  hitstun: 30,
  blockstun: 20,
  knockback: 16,
  zone: { offset: 40, width: 300 },
};

const SUPER_TUNING = {
  startup: 60,
  active: 8,
  recovery: 30,
  hitstun: 45,
  blockstun: 30,
  knockback: 24,
  zone: { offset: -100, width: 700 },
};

const ZONE_MOVES: ReadonlyArray<MoveDef> = [
  zoneMove('bhashan_special', 'Point of Order', 'special', SPECIAL_TUNING),
  zoneMove('bhashan_super', 'Non-Stop Bhashan', 'super', SUPER_TUNING),
  zoneMove('dashboard_special', 'White Paper', 'special', SPECIAL_TUNING),
  zoneMove('dashboard_super', 'Live Dashboard', 'super', SUPER_TUNING),
  zoneMove('dumdaar_special', 'Table Thump', 'special', SPECIAL_TUNING),
  zoneMove('dumdaar_super', 'Grand Entrance', 'super', SUPER_TUNING),
  zoneMove('chhote_special', 'Silver Spoon', 'special', SPECIAL_TUNING),
  zoneMove('chhote_super', 'Succession Plan', 'super', SUPER_TUNING),
  zoneMove('ilaka_special', 'Local Favour', 'special', SPECIAL_TUNING),
  zoneMove('ilaka_super', 'Grand Inauguration', 'super', SUPER_TUNING),
  zoneMove('filebabu_special', 'Committee of Inquiry', 'special', SPECIAL_TUNING),
  zoneMove('filebabu_super', 'Quarterly Audit', 'super', SUPER_TUNING),
  zoneMove('canteen_special', 'Notice Board Slam', 'special', SPECIAL_TUNING),
  zoneMove('canteen_super', 'All-Nighter', 'super', SUPER_TUNING),
  zoneMove('retake_special', 'Press Conference', 'special', SPECIAL_TUNING),
  zoneMove('retake_super', 'Blockbuster Finale', 'super', SUPER_TUNING),
];

const MOVES: Readonly<Record<string, MoveDef>> = {
  punch: PUNCH,
  kick: KICK,
  ...Object.fromEntries(FINISHERS.map(([id, name]) => [id, finisher(id, name)])),
  ...Object.fromEntries(ZONE_MOVES.map((move) => [move.id, move])),
};

/** Raised when a move id has no definition. */
export class UnknownMoveError extends Error {
  constructor(moveId: string) {
    super(`Unknown move: ${moveId}`);
    this.name = 'UnknownMoveError';
  }
}

/** Looks up a move definition by id. */
export function getMove(moveId: string): MoveDef {
  const move = MOVES[moveId];
  if (move === undefined) throw new UnknownMoveError(moveId);
  return move;
}

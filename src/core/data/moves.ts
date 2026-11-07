/**
 * Static move definitions: the basic attacks and each of the 14 fighters' guard-breaking finishers.
 * Each fighter also has a zone-based special and super. Durations are in ticks and distances in world units.
 */

import type { MoveDef } from '../types';
import { BASE_SPECIAL_ZONE, BASE_SUPER_ZONE, MOVE_FEEL } from './moveFeel';
import { MOVE_NAMES } from './moveNames';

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
const BASE_DAMAGE: DamageTuning = { finisher: 110, special: 120, super: 750 };

/**
 * Per-fighter damage, tuned by the balance test. Each fighter keeps the order
 * super > special > finisher > kick (60) > punch (40).
 */
const DAMAGE_TUNING: Readonly<Record<string, DamageTuning>> = {
  gavel: { finisher: 69, special: 78, super: 479 },
  ribbon: { finisher: 79, special: 88, super: 531 },
  tez: { finisher: 85, special: 96, super: 572 },
  anna: { finisher: 98, special: 108, super: 678 },
  shaw: { finisher: 109, special: 120, super: 749 },
  rahool: { finisher: 170, special: 180, super: 1030 },
  kejri: { finisher: 112, special: 122, super: 750 },
  camera: { finisher: 141, special: 152, super: 929 },
  cockroach: { finisher: 126, special: 136, super: 835 },
  akhil: { finisher: 117, special: 127, super: 780 },
  palti: { finisher: 141, special: 151, super: 929 },
  maya: { finisher: 136, special: 147, super: 913 },
};

/** Damage of a move of the given kind for the fighter whose id starts the move id. */
function damageOf(moveId: string, kind: keyof DamageTuning): number {
  return (DAMAGE_TUNING[fighterOf(moveId)] ?? BASE_DAMAGE)[kind];
}

/** Fighter id at the start of a move id. */
function fighterOf(moveId: string): string {
  return moveId.split('_')[0] ?? '';
}

/** Builds a guard-breaking finisher; damage, reach and startup can differ per fighter. */
function finisher(id: string, name: string): MoveDef {
  const feel = MOVE_FEEL[fighterOf(id)];
  return {
    id,
    name,
    kind: 'finisher',
    startup: feel?.finisherStartup ?? 10,
    active: 4,
    recovery: 16,
    damage: damageOf(id, 'finisher'),
    hitstun: 30,
    blockstun: 20,
    reach: feel?.finisherReach ?? 140,
    knockback: 18,
    guardBreak: true,
    zone: null,
  };
}

/** Id suffixes of a fighter's two finishers, in the order MOVE_NAMES lists them. */
const FINISHER_SUFFIXES = ['finisher_a', 'finisher_b'] as const;

/** Every finisher as [move id, display name]. */
const FINISHERS: ReadonlyArray<readonly [string, string]> = Object.entries(MOVE_NAMES).flatMap(
  ([fighterId, names]) =>
    FINISHER_SUFFIXES.map((suffix, index): readonly [string, string] => [
      `${fighterId}_${suffix}`,
      names[index] ?? '',
    ]),
);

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

/**
 * Special recovery in ticks. A guard-broken defender is helpless for 40 ticks, so with the guard-break
 * bonus a recovery of 31 leaves at least 12 free ticks before the attacker's next opener lands.
 */
const SPECIAL_RECOVERY_TICKS = 31;

const SPECIAL_TUNING = {
  startup: 30,
  active: 6,
  recovery: SPECIAL_RECOVERY_TICKS,
  hitstun: 30,
  blockstun: 20,
  knockback: 16,
};

const SUPER_TUNING = {
  startup: 60,
  active: 8,
  recovery: 30,
  hitstun: 45,
  blockstun: 30,
  knockback: 24,
};

const ZONE_MOVES: ReadonlyArray<MoveDef> = Object.entries(MOVE_NAMES).flatMap(
  ([fighterId, names]) => {
    const feel = MOVE_FEEL[fighterId];
    return [
      zoneMove(`${fighterId}_special`, names[2], 'special', {
        ...SPECIAL_TUNING,
        startup: feel?.specialStartup ?? SPECIAL_TUNING.startup,
        zone: feel?.specialZone ?? BASE_SPECIAL_ZONE,
      }),
      zoneMove(`${fighterId}_super`, names[3], 'super', {
        ...SUPER_TUNING,
        startup: feel?.superStartup ?? SUPER_TUNING.startup,
        zone: feel?.superZone ?? BASE_SUPER_ZONE,
      }),
    ];
  },
);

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

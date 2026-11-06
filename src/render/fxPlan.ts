/**
 * Pure planning of combat effects: maps a game event to the sparks, ring and camera shake it
 * should produce. Keeping the numbers here, away from Three.js, lets them be tested and tuned.
 */

import type { GameEvent } from '../core/types';

const HIT_COLOR = 0xffd23e;
const BLOCK_COLOR = 0x7fd8ff;
const PERFECT_COLOR = 0xffe98a;
const GUARD_BREAK_COLOR = 0xd6287f;
const KO_COLOR = 0xffffff;
const SUPER_COLOR = 0xffc22e;
const SPECIAL_COLOR = 0xff2fa0;

const HIT_BASE_PARTICLES = 6;
/** Damage per extra spark on a hit. */
const DAMAGE_PER_SPARK = 20;
const HIT_MAX_EXTRA_PARTICLES = 10;
/** Camera shake in scene units per point of damage, before the cap. */
const SHAKE_PER_DAMAGE = 0.0006;
const HIT_MAX_SHAKE = 0.16;
const BLOCK_PARTICLES = 5;
const BLOCK_SHAKE = 0.02;
const BLOCK_RING_SIZE = 0.8;
const PERFECT_PARTICLES = 14;
const PERFECT_SHAKE = 0.06;
const PERFECT_RING_SIZE = 2.2;
const GUARD_BREAK_PARTICLES = 18;
const GUARD_BREAK_SHAKE = 0.14;
const GUARD_BREAK_RING_SIZE = 1.8;
const KO_PARTICLES = 16;
const KO_SHAKE = 0.15;
const SPECIAL_PARTICLES = 8;
const SPECIAL_RING_SIZE = 1.4;
const SUPER_PARTICLES = 14;
const SUPER_RING_SIZE = 2.2;
const NO_SHAKE = 0;
const TABLE_COLOR = 0xc08a4e;
const TABLE_PARTICLES = 20;
const TABLE_SHAKE = 0.16;
const TABLE_RING_SIZE = 1.6;
/** Height of a breaking table's burst, in world units. */
const TABLE_BURST_Y = 50;

/** Where an effect appears: a world point, or on a fighter wherever it stands. */
export type FxAnchor = { world: { x: number; y: number; z: number } } | { fighter: 0 | 1 };

/** A ring that expands from the anchor and fades. */
export interface FxRing {
  color: number;
  /** Final radius in scene units. */
  size: number;
}

/** Everything one event adds to the scene. */
export interface FxPlan {
  anchor: FxAnchor;
  /** Number of spark particles to burst out. */
  particles: number;
  color: number;
  ring: FxRing | null;
  /** Camera shake strength in scene units; 0 for none. */
  shake: number;
  /** True when the defender's body should flash. */
  flashDefender: 0 | 1 | null;
}

/** Plan for a landed hit: sparks scaled by damage and a flash of the defender. */
function hitPlan(event: Extract<GameEvent, { type: 'hit' }>): FxPlan {
  const extra = Math.min(HIT_MAX_EXTRA_PARTICLES, Math.trunc(event.damage / DAMAGE_PER_SPARK));
  return {
    anchor: { world: { x: event.x, y: event.y, z: event.z } },
    particles: HIT_BASE_PARTICLES + extra,
    color: HIT_COLOR,
    ring: null,
    shake: Math.min(HIT_MAX_SHAKE, event.damage * SHAKE_PER_DAMAGE),
    flashDefender: event.defender,
  };
}

/** Returns the effect plan for an event, or null when the event has no visual effect. */
export function fxPlanFor(event: GameEvent): FxPlan | null {
  switch (event.type) {
    case 'hit':
      return hitPlan(event);
    case 'block':
      return {
        anchor: { world: { x: event.x, y: event.y, z: event.z } },
        particles: BLOCK_PARTICLES,
        color: BLOCK_COLOR,
        ring: { color: BLOCK_COLOR, size: BLOCK_RING_SIZE },
        shake: BLOCK_SHAKE,
        flashDefender: null,
      };
    case 'perfectBlock':
      return {
        anchor: { fighter: event.defender },
        particles: PERFECT_PARTICLES,
        color: PERFECT_COLOR,
        ring: { color: PERFECT_COLOR, size: PERFECT_RING_SIZE },
        shake: PERFECT_SHAKE,
        flashDefender: null,
      };
    case 'guardBreak':
      return {
        anchor: { fighter: event.defender },
        particles: GUARD_BREAK_PARTICLES,
        color: GUARD_BREAK_COLOR,
        ring: { color: GUARD_BREAK_COLOR, size: GUARD_BREAK_RING_SIZE },
        shake: GUARD_BREAK_SHAKE,
        flashDefender: null,
      };
    case 'ko':
      return {
        anchor: { fighter: event.fighter },
        particles: KO_PARTICLES,
        color: KO_COLOR,
        ring: null,
        shake: KO_SHAKE,
        flashDefender: null,
      };
    case 'tableBreak':
      return {
        anchor: { world: { x: event.x, y: TABLE_BURST_Y, z: event.z } },
        particles: TABLE_PARTICLES,
        color: TABLE_COLOR,
        ring: { color: TABLE_COLOR, size: TABLE_RING_SIZE },
        shake: TABLE_SHAKE,
        flashDefender: event.fighter,
      };
    case 'specialStart':
      return startPlan(event.fighter, SPECIAL_COLOR, SPECIAL_PARTICLES, SPECIAL_RING_SIZE);
    case 'superStart':
      return startPlan(event.fighter, SUPER_COLOR, SUPER_PARTICLES, SUPER_RING_SIZE);
    default:
      return null;
  }
}

/** Plan for the burst of energy around a fighter starting a special or super. */
function startPlan(fighter: 0 | 1, color: number, particles: number, size: number): FxPlan {
  return {
    anchor: { fighter },
    particles,
    color,
    ring: { color, size },
    shake: NO_SHAKE,
    flashDefender: null,
  };
}

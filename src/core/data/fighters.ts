/**
 * Static fighter definitions: tuning, signature combos and the plain-data model look. The render
 * layer reads the visual through getFighterDef; the core never draws anything.
 */

import { DEFAULT_SPECIAL_RECHARGE, MAX_HEALTH, WALK_SPEED } from '../constants';
import type { FighterDef } from '../types';

const BHASHAN: FighterDef = {
  id: 'bhashan',
  name: 'Bhashan Bhaiya',
  archetype: 'Firebrand Orator',
  passive: 'onARoll',
  maxHealth: MAX_HEALTH,
  walkSpeed: WALK_SPEED,
  specialRecharge: DEFAULT_SPECIAL_RECHARGE,
  combos: [
    { sequence: ['punch', 'punch', 'kick'], finisherMoveId: 'bhashan_finisher_a' },
    { sequence: ['kick', 'punch', 'kick'], finisherMoveId: 'bhashan_finisher_b' },
  ],
  specialMoveId: 'bhashan_special',
  superMoveId: 'bhashan_super',
  visual: {
    torsoWidth: 66,
    torsoHeight: 56,
    armLength: 58,
    legLength: 54,
    limbRadius: 11,
    headScalePct: 100,
    palette: {
      skin: 0xc98d5f,
      hair: 0x241a22,
      shirt: 0xf26d4f,
      vest: 0x2c2f6e,
      trousers: 0x6a568f,
      shoes: 0x241a22,
    },
    moustache: true,
    spectacles: false,
  },
};

const DASHBOARD: FighterDef = {
  id: 'dashboard',
  name: 'Dr. Dashboard',
  archetype: 'Technocrat CM',
  passive: 'firewallPatch',
  maxHealth: MAX_HEALTH,
  walkSpeed: WALK_SPEED,
  specialRecharge: DEFAULT_SPECIAL_RECHARGE,
  combos: [
    { sequence: ['punch', 'kick', 'kick'], finisherMoveId: 'dashboard_finisher_a' },
    { sequence: ['kick', 'kick', 'punch'], finisherMoveId: 'dashboard_finisher_b' },
  ],
  specialMoveId: 'dashboard_special',
  superMoveId: 'dashboard_super',
  visual: {
    torsoWidth: 52,
    torsoHeight: 60,
    armLength: 60,
    legLength: 60,
    limbRadius: 9,
    headScalePct: 94,
    palette: {
      skin: 0xa8734a,
      hair: 0x37303d,
      shirt: 0x5bc4ff,
      vest: 0xb22e7f,
      trousers: 0x6d7388,
      shoes: 0x3b2a22,
    },
    moustache: false,
    spectacles: true,
  },
};

/** Every fighter definition by id. */
export const FIGHTERS: Readonly<Record<string, FighterDef>> = {
  bhashan: BHASHAN,
  dashboard: DASHBOARD,
};

/** Raised when a fighter id has no definition. */
export class UnknownFighterError extends Error {
  constructor(fighterId: string) {
    super(`Unknown fighter: ${fighterId}`);
    this.name = 'UnknownFighterError';
  }
}

/** Looks up a fighter definition by id. */
export function getFighterDef(fighterId: string): FighterDef {
  const def = FIGHTERS[fighterId];
  if (def === undefined) throw new UnknownFighterError(fighterId);
  return def;
}

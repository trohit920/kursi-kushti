/**
 * Static fighter definitions for the 8-fighter roster: tuning, signature combos and the plain-data
 * model look. The render layer reads the visual through getFighterDef; the core never draws anything.
 */

import {
  DEFAULT_SPECIAL_RECHARGE,
  HOSTEL_HEALTH_PCT,
  HOSTEL_SPECIAL_RECHARGE,
  HOSTEL_WALK_SPEED,
  MAX_HEALTH,
  PERCENT_SCALE,
  PERFECT_BLOCK_WINDOW_TICKS,
  PERFECT_SUPER_BONUS,
  RETAKE_SUPER_BONUS,
  RETAKE_WINDOW_TICKS,
  THICK_SKIN_WALK_SPEED,
  WALK_SPEED,
} from '../constants';
import type { FighterDef } from '../types';

/** Tuning every fighter starts from; a fighter overrides only what makes it different. */
const DEFAULT_TUNING = {
  maxHealth: MAX_HEALTH,
  walkSpeed: WALK_SPEED,
  specialRecharge: DEFAULT_SPECIAL_RECHARGE,
  perfectWindowTicks: PERFECT_BLOCK_WINDOW_TICKS,
  perfectSuperBonus: PERFECT_SUPER_BONUS,
};

const BHASHAN: FighterDef = {
  id: 'bhashan',
  name: 'Bhashan Bhaiya',
  archetype: 'Firebrand Orator',
  passive: 'onARoll',
  ...DEFAULT_TUNING,
  combos: [
    { sequence: ['punch', 'punch', 'kick'], finisherMoveId: 'bhashan_finisher_a' },
    { sequence: ['kick', 'punch', 'kick'], finisherMoveId: 'bhashan_finisher_b' },
  ],
  specialMoveId: 'bhashan_special',
  superMoveId: 'bhashan_super',
  visual: {
    torsoWidth: 74,
    torsoHeight: 58,
    armLength: 58,
    legLength: 46,
    limbRadius: 11,
    headScalePct: 108,
    palette: {
      skin: 0xb57a52,
      hair: 0x241a22,
      shirt: 0xc2263f,
      vest: 0x2c2f6e,
      trousers: 0x6a568f,
      shoes: 0x241a22,
      drape: 0x2c2f6e,
    },
    hair: 'quiff',
    moustache: 'curved',
    brows: 'angry',
    mouth: 'open',
    sleeves: 'fitted',
    worn: ['beltMegaphone'],
    specialProp: 'megaphone',
    superProp: 'megaphone',
  },
};

const DASHBOARD: FighterDef = {
  id: 'dashboard',
  name: 'Dr. Dashboard',
  archetype: 'Technocrat CM',
  passive: 'firewallPatch',
  ...DEFAULT_TUNING,
  combos: [
    { sequence: ['punch', 'kick', 'kick'], finisherMoveId: 'dashboard_finisher_a' },
    { sequence: ['kick', 'kick', 'punch'], finisherMoveId: 'dashboard_finisher_b' },
  ],
  specialMoveId: 'dashboard_special',
  superMoveId: 'dashboard_super',
  visual: {
    torsoWidth: 50,
    torsoHeight: 62,
    armLength: 60,
    legLength: 62,
    limbRadius: 8,
    headScalePct: 92,
    palette: {
      skin: 0x6f4630,
      hair: 0x37303d,
      shirt: 0x5bc4ff,
      vest: 0xb22e7f,
      trousers: 0x6d7388,
      shoes: 0x3b2a22,
      drape: 0xb22e7f,
    },
    hair: 'sidePart',
    moustache: 'none',
    brows: 'raised',
    mouth: 'flat',
    sleeves: 'fitted',
    worn: ['headset', 'laptop'],
    specialProp: 'floatingCharts',
    superProp: 'floatingCharts',
  },
};

const DUMDAAR: FighterDef = {
  id: 'dumdaar',
  name: 'Dada Dumdaar',
  archetype: 'Strongman',
  passive: 'thickSkin',
  ...DEFAULT_TUNING,
  walkSpeed: THICK_SKIN_WALK_SPEED,
  combos: [
    { sequence: ['kick', 'punch', 'kick'], finisherMoveId: 'dumdaar_finisher_a' },
    { sequence: ['kick', 'kick', 'kick'], finisherMoveId: 'dumdaar_finisher_b' },
  ],
  specialMoveId: 'dumdaar_special',
  superMoveId: 'dumdaar_super',
  visual: {
    torsoWidth: 112,
    torsoHeight: 70,
    armLength: 66,
    legLength: 44,
    limbRadius: 19,
    headScalePct: 76,
    palette: {
      skin: 0xa8734a,
      hair: 0x1b1b1f,
      shirt: 0x7a1f2b,
      vest: 0x7a1f2b,
      trousers: 0x2a2d3a,
      shoes: 0x15151a,
      drape: 0x3a3a44,
    },
    hair: 'shaved',
    moustache: 'handlebar',
    brows: 'angry',
    mouth: 'flat',
    sleeves: 'none',
    worn: [],
    specialProp: null,
    superProp: null,
  },
};

const CHHOTE: FighterDef = {
  id: 'chhote',
  name: 'Chhote Sahab',
  archetype: 'Dynast Heir',
  passive: 'familySeat',
  ...DEFAULT_TUNING,
  combos: [
    { sequence: ['punch', 'kick', 'punch'], finisherMoveId: 'chhote_finisher_a' },
    { sequence: ['kick', 'punch', 'punch'], finisherMoveId: 'chhote_finisher_b' },
  ],
  specialMoveId: 'chhote_special',
  superMoveId: 'chhote_super',
  visual: {
    torsoWidth: 42,
    torsoHeight: 62,
    armLength: 58,
    legLength: 74,
    limbRadius: 7,
    headScalePct: 112,
    palette: {
      skin: 0x8a5a3c,
      hair: 0x4a2f1e,
      shirt: 0xd8c3a5,
      vest: 0x2f3e66,
      trousers: 0x7a5c3e,
      shoes: 0x5a4636,
      drape: 0x2f3e66,
    },
    hair: 'floppy',
    moustache: 'none',
    brows: 'raised',
    mouth: 'smirk',
    sleeves: 'baggy',
    worn: ['blazer'],
    specialProp: 'silverSpoon',
    superProp: 'silverSpoon',
  },
};

const ILAKA: FighterDef = {
  id: 'ilaka',
  name: 'Ilaka Supremo',
  archetype: 'Regional Satrap',
  passive: 'homeTurf',
  ...DEFAULT_TUNING,
  combos: [
    { sequence: ['punch', 'punch', 'kick'], finisherMoveId: 'ilaka_finisher_a' },
    { sequence: ['kick', 'kick', 'kick'], finisherMoveId: 'ilaka_finisher_b' },
  ],
  specialMoveId: 'ilaka_special',
  superMoveId: 'ilaka_super',
  visual: {
    torsoWidth: 86,
    torsoHeight: 56,
    armLength: 54,
    legLength: 48,
    limbRadius: 13,
    headScalePct: 104,
    palette: {
      skin: 0xd9a678,
      hair: 0x3a3a3a,
      shirt: 0x9c5a3c,
      vest: 0x1d5f7a,
      trousers: 0x3a2f2a,
      shoes: 0x1c1410,
      drape: 0x8a7f72,
    },
    hair: 'receding',
    moustache: 'none',
    brows: 'bushy',
    mouth: 'flat',
    sleeves: 'fitted',
    worn: ['shawl'],
    specialProp: null,
    superProp: 'giantScissors',
  },
};

const FILEBABU: FighterDef = {
  id: 'filebabu',
  name: 'File Babu',
  archetype: 'Bureaucrat-Turned-Neta',
  passive: 'redTape',
  ...DEFAULT_TUNING,
  combos: [
    { sequence: ['punch', 'punch', 'punch'], finisherMoveId: 'filebabu_finisher_a' },
    { sequence: ['kick', 'punch', 'kick'], finisherMoveId: 'filebabu_finisher_b' },
  ],
  specialMoveId: 'filebabu_special',
  superMoveId: 'filebabu_super',
  visual: {
    torsoWidth: 48,
    torsoHeight: 64,
    armLength: 52,
    legLength: 58,
    limbRadius: 8,
    headScalePct: 96,
    palette: {
      skin: 0x7e5236,
      hair: 0x9a9a9a,
      shirt: 0xb7b3c9,
      vest: 0x6b4f8f,
      trousers: 0x4a4a52,
      shoes: 0x2b2b2b,
      drape: 0x6b4f8f,
    },
    hair: 'combed',
    moustache: 'none',
    brows: 'worried',
    mouth: 'flat',
    sleeves: 'fitted',
    worn: ['spectacles', 'fileStack'],
    specialProp: 'flyingFiles',
    superProp: 'flyingFiles',
  },
};

const CANTEEN: FighterDef = {
  id: 'canteen',
  name: 'Canteen Neta',
  archetype: 'Student Leader',
  passive: 'hostelHustle',
  ...DEFAULT_TUNING,
  maxHealth: Math.trunc((MAX_HEALTH * HOSTEL_HEALTH_PCT) / PERCENT_SCALE),
  walkSpeed: HOSTEL_WALK_SPEED,
  specialRecharge: HOSTEL_SPECIAL_RECHARGE,
  combos: [
    { sequence: ['kick', 'punch', 'punch'], finisherMoveId: 'canteen_finisher_a' },
    { sequence: ['punch', 'kick', 'kick'], finisherMoveId: 'canteen_finisher_b' },
  ],
  specialMoveId: 'canteen_special',
  superMoveId: 'canteen_super',
  visual: {
    torsoWidth: 40,
    torsoHeight: 48,
    armLength: 56,
    legLength: 62,
    limbRadius: 7,
    headScalePct: 114,
    palette: {
      skin: 0xc98d5f,
      hair: 0x14110f,
      shirt: 0x2f5be0,
      vest: 0xf26b8a,
      trousers: 0x2b2f3a,
      shoes: 0xd0d0d8,
      drape: 0xf26b8a,
    },
    hair: 'spiky',
    moustache: 'none',
    brows: 'raised',
    mouth: 'open',
    sleeves: 'fitted',
    worn: ['backpack'],
    specialProp: 'noticeBoard',
    superProp: 'noticeBoard',
  },
};

const RETAKE: FighterDef = {
  id: 'retake',
  name: 'Retake Raja',
  archetype: 'Film-Star Politician',
  passive: 'retake',
  ...DEFAULT_TUNING,
  perfectWindowTicks: RETAKE_WINDOW_TICKS,
  perfectSuperBonus: RETAKE_SUPER_BONUS,
  combos: [
    { sequence: ['punch', 'kick', 'punch'], finisherMoveId: 'retake_finisher_a' },
    { sequence: ['kick', 'kick', 'punch'], finisherMoveId: 'retake_finisher_b' },
  ],
  specialMoveId: 'retake_special',
  superMoveId: 'retake_super',
  visual: {
    torsoWidth: 66,
    torsoHeight: 60,
    armLength: 60,
    legLength: 66,
    limbRadius: 10,
    headScalePct: 92,
    palette: {
      skin: 0x9e6b47,
      hair: 0x120d0b,
      shirt: 0x1e1e2e,
      vest: 0xe0285a,
      trousers: 0x3c3c5e,
      shoes: 0xb0a090,
      drape: 0x7d1f5c,
    },
    hair: 'mane',
    moustache: 'none',
    brows: 'raised',
    mouth: 'smirk',
    sleeves: 'fitted',
    worn: ['sunglasses', 'cape'],
    specialProp: null,
    superProp: 'clapperboard',
  },
};

/** Every fighter definition by id. */
export const FIGHTERS: Readonly<Record<string, FighterDef>> = {
  bhashan: BHASHAN,
  dashboard: DASHBOARD,
  dumdaar: DUMDAAR,
  chhote: CHHOTE,
  ilaka: ILAKA,
  filebabu: FILEBABU,
  canteen: CANTEEN,
  retake: RETAKE,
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

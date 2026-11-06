import { describe, expect, it } from 'vitest';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import type { FighterDef } from '../../src/core/types';
import { BANNED_WORDS, WORD_PATTERN } from './contentWords';
import { ROSTER_IDS } from './helpers';

const ROSTER_SIZE = 14;
/** Least gap between the lightest and darkest skin tone, summed over the three channels. */
const SKIN_RANGE_FLOOR = 180;

/** Fighter ids, names and passive engines exactly as the spec's Revision 2 table lists them. */
const SPEC_TABLE: ReadonlyArray<readonly [string, string, string]> = [
  ['mody', 'Mitron Mody', 'onARoll'],
  ['shaw', 'Shaw Saheb', 'homeTurf'],
  ['rahool', 'Yatra Rahool', 'hostelHustle'],
  ['khargosh', 'Khargosh Saheb', 'thickSkin'],
  ['akhil', 'Lal Topi Akhil', 'homeTurf'],
  ['kejri', 'Muffler Kejri', 'redTape'],
  ['cockroach', 'Cockroach Convenor', 'familySeat'],
  ['tez', 'Tez Bhaiya', 'onARoll'],
  ['palti', 'Palti Babu', 'retake'],
  ['maya', 'Maya Behen', 'retake'],
  ['cyber', 'Cyber Babu', 'firewallPatch'],
  ['autobhau', 'Auto Bhau', 'thickSkin'],
  ['camera', 'Camera Saheb', 'redTape'],
  ['anna', 'Scarf Anna', 'homeTurf'],
];

/** Display name of each passive per fighter, as the spec's table renames them. */
const RENAMED_PASSIVES: Readonly<Record<string, string>> = {
  rahool: 'Long Walk',
  kejri: 'Dharna',
  cockroach: 'Unkillable',
  palti: 'U-Turn',
  maya: 'Command',
  camera: 'Flash',
};

const WHITE_FLOOR = 0xe0;
const GREEN_LEAD = 24;
const SAFFRON_RED_FLOOR = 0xe0;
const SAFFRON_GREEN_LOW = 0x80;
const SAFFRON_GREEN_HIGH = 0xb8;
const SAFFRON_BLUE_CEIL = 0x60;
const CHANNEL_MASK = 0xff;
const RED_SHIFT = 16;
const GREEN_SHIFT = 8;

/** Splits a 0xRRGGBB colour into its channels. */
function channels(colour: number): [number, number, number] {
  return [
    (colour >> RED_SHIFT) & CHANNEL_MASK,
    (colour >> GREEN_SHIFT) & CHANNEL_MASK,
    colour & CHANNEL_MASK,
  ];
}

/** True for a near-white colour. */
function isWhite(colour: number): boolean {
  return Math.min(...channels(colour)) >= WHITE_FLOOR;
}

/** True for a clearly green colour. */
function isGreen(colour: number): boolean {
  const [red, green, blue] = channels(colour);
  return green > red + GREEN_LEAD && green > blue + GREEN_LEAD;
}

/** True for the saffron band. */
function isSaffron(colour: number): boolean {
  const [red, green, blue] = channels(colour);
  return (
    red >= SAFFRON_RED_FLOOR &&
    green >= SAFFRON_GREEN_LOW &&
    green <= SAFFRON_GREEN_HIGH &&
    blue <= SAFFRON_BLUE_CEIL
  );
}

/** The cloth colours of a fighter: everything but skin and hair. */
function clothColours(def: FighterDef): number[] {
  const { skin: _skin, hair: _hair, ...clothes } = def.visual.palette;
  return Object.values(clothes);
}

/** Every player-facing line of a fighter: names, archetype, passive copy and move names. */
function allCopyOf(def: FighterDef): string[] {
  return [...namesOf(def), def.passiveName, def.passiveLine];
}

/** Every player-facing name of a fighter: its own name, archetype and the names of its moves. */
function namesOf(def: FighterDef): string[] {
  const moveIds = [
    ...def.combos.map((combo) => combo.finisherMoveId),
    def.specialMoveId,
    def.superMoveId,
  ];
  return [def.name, def.archetype, ...moveIds.map((id) => getMove(id).name)];
}

describe('roster', () => {
  const defs = Object.values(FIGHTERS);

  it('has the 14 fighters of the spec table with unique ids, exact names and engines', () => {
    expect(Object.keys(FIGHTERS)).toEqual([...ROSTER_IDS]);
    expect(new Set(defs.map((def) => def.id)).size).toBe(ROSTER_SIZE);
    expect(SPEC_TABLE).toHaveLength(ROSTER_SIZE);
    for (const [id, name, passive] of SPEC_TABLE) {
      const def = getFighterDef(id);
      expect(def.name).toBe(name);
      expect(def.passive).toBe(passive);
    }
  });

  it.each(ROSTER_IDS)('%s has every referenced move defined and namespaced', (id) => {
    const def = getFighterDef(id);
    expect(def.id).toBe(id);
    for (const moveId of [
      ...def.combos.map((combo) => combo.finisherMoveId),
      def.specialMoveId,
      def.superMoveId,
    ]) {
      expect(getMove(moveId).id).toBe(moveId);
      expect(moveId.startsWith(`${id}_`)).toBe(true);
    }
  });

  it('gives every fighter 2 finishers, a special and a super with names used by nobody else', () => {
    const names = defs
      .flatMap(namesOf)
      .filter((name) => !defs.some((def) => def.archetype === name));
    const mine = names.filter((name) => !defs.some((def) => def.name === name));
    expect(mine).toHaveLength(ROSTER_SIZE * 4);
    expect(new Set(mine).size).toBe(mine.length);
    for (const reserved of ['Punch', 'Kick']) expect(names).not.toContain(reserved);
  });

  it.each(ROSTER_IDS)(
    'keeps the damage order super, special, finisher, kick, punch for %s',
    (id) => {
      const def = getFighterDef(id);
      const finishers = def.combos.map((combo) => getMove(combo.finisherMoveId).damage);
      const special = getMove(def.specialMoveId).damage;
      const superDamage = getMove(def.superMoveId).damage;
      for (const damage of finishers) {
        expect(damage).toBeGreaterThan(getMove('kick').damage);
        expect(damage).toBeLessThan(special);
      }
      expect(getMove('kick').damage).toBeGreaterThan(getMove('punch').damage);
      expect(special).toBeLessThan(superDamage);
      expect(new Set(finishers).size).toBe(1);
    },
  );

  it('keeps the damage the first two fighters were specified with', () => {
    for (const id of ['mody', 'cyber']) {
      const def = getFighterDef(id);
      expect(getMove(def.combos[0].finisherMoveId).damage).toBe(110);
      expect(getMove(def.specialMoveId).damage).toBe(120);
      expect(getMove(def.superMoveId).damage).toBe(750);
    }
  });

  it.each(ROSTER_IDS)('makes the super of %s out-damage its best chain per tick', (id) => {
    const def = getFighterDef(id);
    const perTick = (moveId: string): number => {
      const move = getMove(moveId);
      return move.damage / (move.startup + move.active + move.recovery);
    };
    const chainPerTick = (sequence: readonly string[], finisherId: string): number => {
      const moves = [sequence[0], sequence[1]].map((button) => getMove(button ?? 'punch'));
      const all = [...moves, getMove(finisherId)];
      const damage = all.reduce((sum, move) => sum + move.damage, 0);
      const ticks = all.reduce((sum, move) => sum + move.startup + move.active + move.recovery, 0);
      return damage / ticks;
    };
    const bestChain = Math.max(
      ...def.combos.map((combo) => chainPerTick(combo.sequence, combo.finisherMoveId)),
    );
    expect(perTick(def.superMoveId)).toBeGreaterThan(bestChain);
  });

  it('keeps archetypes unique', () => {
    expect(new Set(defs.map((def) => def.archetype)).size).toBe(ROSTER_SIZE);
  });

  it('gives every fighter a passive name and one-line description, with the table renames', () => {
    for (const def of defs) {
      expect(def.passiveName.length).toBeGreaterThan(0);
      expect(def.passiveLine.length).toBeGreaterThan(0);
      expect(def.passiveLine.includes('\n')).toBe(false);
    }
    for (const [id, name] of Object.entries(RENAMED_PASSIVES)) {
      expect(getFighterDef(id).passiveName).toBe(name);
    }
  });

  it('keeps banned words out of every name, archetype, passive line and move', () => {
    const words = defs
      .flatMap(allCopyOf)
      .flatMap((text) => text.toLowerCase().match(WORD_PATTERN) ?? []);
    expect(words.filter((word) => BANNED_WORDS.includes(word))).toEqual([]);
  });

  it('gives each fighter two different sequences and no two fighters the same pair', () => {
    const pairs = defs.map((def) => {
      const [first, second] = def.combos.map((combo) => combo.sequence.join('-'));
      expect(first).not.toBe(second);
      return [first, second].sort().join(' | ');
    });
    expect(new Set(pairs).size).toBe(ROSTER_SIZE);
  });

  it('gives every fighter a different look, with proportions and palette not shared', () => {
    const looks = defs.map((def) => JSON.stringify(def.visual));
    expect(new Set(looks).size).toBe(ROSTER_SIZE);
    const palettes = defs.map((def) => JSON.stringify(def.visual.palette));
    expect(new Set(palettes).size).toBe(ROSTER_SIZE);
    const shirts = defs.map((def) => def.visual.palette.shirt);
    expect(new Set(shirts).size).toBe(ROSTER_SIZE);
    const builds = defs.map((def) =>
      [
        def.visual.torsoWidth,
        def.visual.torsoHeight,
        def.visual.armLength,
        def.visual.legLength,
      ].join(),
    );
    expect(new Set(builds).size).toBe(ROSTER_SIZE);
  });

  it.each(ROSTER_IDS)('keeps %s from wearing the saffron, white and green trio together', (id) => {
    const cloth = clothColours(getFighterDef(id));
    const trio = [cloth.some(isSaffron), cloth.some(isWhite), cloth.some(isGreen)];
    expect(trio.every(Boolean)).toBe(false);
  });

  it.each([
    [[0xff9933, 0xffffff, 0x138808], true],
    [[0xff9933, 0xffffff, 0x2255aa], false],
    [[0xe8891c, 0x2255aa, 0x138808], false],
  ])('detects the trio in %j: %s', (colours, expected) => {
    const found = [colours.some(isSaffron), colours.some(isWhite), colours.some(isGreen)];
    expect(found.every(Boolean)).toBe(expected);
  });

  it('spreads skin tones across a natural range, with a tone of their own for everyone', () => {
    const tones = defs.map((def) => def.visual.palette.skin);
    expect(new Set(tones).size).toBe(ROSTER_SIZE);
    const brightness = tones.map((tone) => {
      const [red, green, blue] = channels(tone);
      return red + green + blue;
    });
    expect(Math.max(...brightness) - Math.min(...brightness)).toBeGreaterThan(SKIN_RANGE_FLOOR);
  });

  it('gives every fighter a different set of face, worn things and sleeves', () => {
    const outfits = defs.map((def) => {
      const { hair, moustache, brows, mouth, sleeves, worn } = def.visual;
      return [hair, moustache, brows, mouth, sleeves, worn.join()].join(':');
    });
    expect(new Set(outfits).size).toBe(ROSTER_SIZE);
  });
});

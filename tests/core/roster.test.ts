import { describe, expect, it } from 'vitest';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import { getMove } from '../../src/core/data/moves';
import type { FighterDef, WornProp } from '../../src/core/types';
import { ROSTER_IDS } from './helpers';

const ROSTER_SIZE = 8;
/** Least gap between the lightest and darkest skin tone, summed over the three channels. */
const SKIN_RANGE_FLOOR = 180;

/** Words that must never appear in a fighter or move name: party names, religions, real people. */
const BANNED_WORDS = [
  'bjp',
  'inc',
  'congress',
  'aap',
  'tmc',
  'bsp',
  'cpi',
  'cpm',
  'sena',
  'dmk',
  'aiadmk',
  'hindu',
  'muslim',
  'islam',
  'christian',
  'sikh',
  'buddhist',
  'jain',
  'allah',
  'ram',
  'jesus',
  'church',
  'mosque',
  'temple',
  'modi',
  'gandhi',
  'nehru',
  'kejriwal',
  'mamata',
  'yogi',
  'rahul',
  'sonia',
  'shah',
  'thackeray',
  'lalu',
  'mulayam',
  'mayawati',
  'jayalalithaa',
  'vajpayee',
  'patel',
  'trump',
  'putin',
];
const WORD_PATTERN = /[a-z]+/g;

const WHITE_FLOOR = 0xe0;
const GREEN_LEAD = 24;
const SAFFRON_RED_FLOOR = 0xe0;
const SAFFRON_GREEN_LOW = 0x80;
const SAFFRON_GREEN_HIGH = 0xb8;
const SAFFRON_BLUE_CEIL = 0x60;
const SAFFRON_HUE_MIN = 10;
const SAFFRON_HUE_MAX = 50;
const SAFFRON_FAMILY_SATURATION = 0.55;
const SAFFRON_FAMILY_VALUE = 0.7;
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

/** True for the three colours the content guardrails keep off costumes: white, green, saffron. */
function isForbiddenColour(colour: number): boolean {
  const [red, green, blue] = channels(colour);
  const white = Math.min(red, green, blue) >= WHITE_FLOOR;
  const isGreen = green > red + GREEN_LEAD && green > blue + GREEN_LEAD;
  const saffron =
    red >= SAFFRON_RED_FLOOR &&
    green >= SAFFRON_GREEN_LOW &&
    green <= SAFFRON_GREEN_HIGH &&
    blue <= SAFFRON_BLUE_CEIL;
  return white || isGreen || saffron;
}

/** Hue of a colour in degrees, with its saturation and brightness in 0..1. */
function hueOf(colour: number): { hue: number; saturation: number; value: number } {
  const [red, green, blue] = channels(colour);
  const top = Math.max(red, green, blue);
  const span = top - Math.min(red, green, blue);
  let hue = 0;
  if (span > 0 && top === red) hue = (((green - blue) / span + 6) % 6) * 60;
  else if (span > 0 && top === green) hue = ((blue - red) / span + 2) * 60;
  else if (span > 0) hue = ((red - green) / span + 4) * 60;
  return { hue, saturation: top === 0 ? 0 : span / top, value: top / CHANNEL_MASK };
}

/** True for vivid oranges of any shade that could read as saffron-coded, coral included. */
function isSaffronFamily(colour: number): boolean {
  const { hue, saturation, value } = hueOf(colour);
  return (
    hue >= SAFFRON_HUE_MIN &&
    hue <= SAFFRON_HUE_MAX &&
    saturation >= SAFFRON_FAMILY_SATURATION &&
    value >= SAFFRON_FAMILY_VALUE
  );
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

  it('has the 8 fighters with unique ids', () => {
    expect(Object.keys(FIGHTERS)).toEqual([...ROSTER_IDS]);
    expect(new Set(defs.map((def) => def.id)).size).toBe(ROSTER_SIZE);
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
    expect(names).toHaveLength(ROSTER_SIZE * 5);
    expect(new Set(names).size).toBe(names.length);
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
    for (const id of ['bhashan', 'dashboard']) {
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

  it('keeps banned words out of every name', () => {
    const words = defs
      .flatMap(namesOf)
      .flatMap((name) => name.toLowerCase().match(WORD_PATTERN) ?? []);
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

  it.each(ROSTER_IDS)('keeps %s costume colours off white, green and saffron', (id) => {
    const palette = getFighterDef(id).visual.palette;
    const forbidden = Object.entries(palette).filter(([, colour]) => isForbiddenColour(colour));
    expect(forbidden).toEqual([]);
  });

  it.each(ROSTER_IDS)('keeps %s clothes out of the whole saffron family', (id) => {
    const { skin: _skin, ...clothes } = getFighterDef(id).visual.palette;
    const coded = Object.entries(clothes).filter(([, colour]) => isSaffronFamily(colour));
    expect(coded).toEqual([]);
  });

  it.each([
    [0xff9933, true],
    [0xf26d4f, true],
    [0xe8891c, true],
    [0xc2263f, false],
    [0x5bc4ff, false],
    [0x7a5c3e, false],
  ])('classes %i as saffron family: %s', (colour, expected) => {
    expect(isSaffronFamily(colour)).toBe(expected);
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

  it('wears spectacles on one fighter only and sunglasses on another, so eyewear is no shorthand', () => {
    const wearing = (prop: WornProp): string[] =>
      defs.filter((def) => def.visual.worn.includes(prop)).map((def) => def.id);
    expect(wearing('spectacles')).toEqual(['filebabu']);
    expect(wearing('sunglasses')).toEqual(['retake']);
  });

  it('gives every fighter a hairstyle of their own', () => {
    expect(new Set(defs.map((def) => def.visual.hair)).size).toBe(ROSTER_SIZE);
  });

  it('gives every fighter a different set of worn things or sleeves', () => {
    const outfits = defs.map((def) => `${def.visual.sleeves}:${def.visual.worn.join()}`);
    expect(new Set(outfits).size).toBe(ROSTER_SIZE);
  });
});

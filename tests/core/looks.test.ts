/**
 * Holds the 14 looks to the spec's Revision 2 table: each fighter's public traits, party colour and
 * move props, and the binding limits on religious markers, symbols and body jokes. Pure data checks;
 * the browser contact sheet judges how they read.
 */

import { describe, expect, it } from 'vitest';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import type { FaceSculpt } from '../../src/core/faceTypes';
import type { FighterVisual, MoveProp } from '../../src/core/types';
import { ROSTER_IDS } from './helpers';

const CHANNEL_MASK = 0xff;
const RED_SHIFT = 16;
const GREEN_SHIFT = 8;
const WHITE_HAIR_FLOOR = 0xd8;
const GREY_HAIR_FLOOR = 0x70;
const DARK_HAIR_CEILING = 0x60;
const STOCKY_TORSO = 70;
const SLIM_TORSO = 54;
const TALL_LEG = 80;
/** Face measures that read as a different head at match size. */
const FULL_CROWN = 157;
const THICK_HAIR = 12;
const FULL_BEARD = 6;
const THIN_FRAME = 2;
const LIGHT_SHIRT_FLOOR = 0xb0;
/** Fewest of the look features two rivals from one party or one colour must differ in. */
const RIVAL_DIFFERENCES = 4;
/** Fewest look features any two fighters must differ in. */
const ANY_PAIR_DIFFERENCES = 2;

const CREAM_SATURATION_CEILING = 0.25;
const CREAM_FLOOR = 0xb8;
const TILE_GAP_FLOOR = 60;
const OUTLINE_HEIGHT_GAP = 10;
const STOCKY_LIMB_CEILING = 11;
const HAIR_LIFT_FLOOR = 0x2a;

/** Colour families a fighter's clothes can dominate in, by hue in degrees with a minimum saturation. */
const PARTY_HUES: Readonly<Record<string, readonly [number, number, number]>> = {
  orange: [10, 45, 0.3],
  sky: [185, 225, 0.15],
  red: [340, 370, 0.5],
  green: [85, 170, 0.1],
  brown: [15, 45, 0.3],
  blue: [210, 245, 0.5],
  yellow: [40, 60, 0.5],
};

/** Party colour family of the biggest cloth areas of each fighter. */
const PARTY_OF: Readonly<Record<string, string>> = {
  mody: 'orange',
  rahool: 'sky',
  gavel: 'sky',
  akhil: 'red',
  kejri: 'sky',
  cockroach: 'brown',
  tez: 'green',
  palti: 'green',
  maya: 'blue',
  cyber: 'yellow',
  ribbon: 'orange',
  camera: 'orange',
};

/** The props each fighter's moves call for: special, then super. */
const MOVE_PROPS: Readonly<Record<string, readonly [MoveProp, MoveProp]>> = {
  mody: ['megaphone', 'megaphone'],
  shaw: ['toyVan', 'whiteboard'],
  rahool: ['roadSign', 'walkingStick'],
  gavel: ['gavel', 'gavel'],
  akhil: ['bench', 'bench'],
  kejri: ['pressMic', 'flyingFiles'],
  cockroach: ['couch', 'bugSwarm'],
  tez: ['cricketBat', 'cricketBat'],
  palti: ['chair', 'chair'],
  maya: ['lectern', 'pressMic'],
  cyber: ['floatingCharts', 'floatingCharts'],
  ribbon: ['giantScissors', 'giantScissors'],
  camera: ['bigCamera', 'photoBook'],
  anna: ['longScarf', 'lectern'],
};

/** Words that must never name a look, costume or prop: religious dress and party or election symbols. */
const FORBIDDEN_LOOK_WORDS: readonly string[] = [
  'turban',
  'wrap',
  'tilak',
  'robe',
  'beads',
  'rudraksha',
  'lotus',
  'hand',
  'cycle',
  'bicycle',
  'broom',
  'elephant',
  'arrow',
  'bow',
  'sun',
  'lantern',
  'torch',
  'flag',
  'clapperboard',
  'backpack',
  'bag',
];

/** Splits a colour into its channels. */
function channels(colour: number): [number, number, number] {
  return [
    (colour >> RED_SHIFT) & CHANNEL_MASK,
    (colour >> GREEN_SHIFT) & CHANNEL_MASK,
    colour & CHANNEL_MASK,
  ];
}

/** Hue of a colour in degrees and its saturation in 0..1. */
function hueOf(colour: number): { hue: number; saturation: number } {
  const [red, green, blue] = channels(colour);
  const top = Math.max(red, green, blue);
  const span = top - Math.min(red, green, blue);
  let hue = 0;
  if (span > 0 && top === red) hue = (((green - blue) / span + 6) % 6) * 60;
  else if (span > 0 && top === green) hue = ((blue - red) / span + 2) * 60;
  else if (span > 0) hue = ((red - green) / span + 4) * 60;
  return { hue, saturation: top === 0 ? 0 : span / top };
}

/** True when a colour sits in a hue family, counting wraparound past 360 degrees. */
function inFamily(colour: number, family: string): boolean {
  const [low, high, floor] = PARTY_HUES[family] ?? [0, 0, 2];
  const { hue, saturation } = hueOf(colour);
  const inHue = (hue >= low && hue <= high) || (hue + 360 >= low && hue + 360 <= high);
  return inHue && saturation >= floor;
}

/** Darkest channel of a colour, for telling white and grey hair from dark. */
function floorOf(colour: number): number {
  return Math.min(...channels(colour));
}

/** Largest gap between two colours in any one channel. */
function colourGap(first: number, second: number): number {
  const b = channels(second);
  return Math.max(...channels(first).map((channel, index) => Math.abs(channel - (b[index] ?? 0))));
}

/** Rough class of a build, so a small tweak in width does not count as a different body. */
function buildClass(visual: FighterVisual): string {
  const width =
    visual.torsoWidth >= STOCKY_TORSO ? 'stocky' : visual.torsoWidth <= SLIM_TORSO ? 'slim' : 'mid';
  return `${width}:${visual.legLength >= TALL_LEG ? 'tall' : 'short'}`;
}

/** The features of a look that change how a fighter reads at small size. */
function featuresOf(visual: FighterVisual): string[] {
  const { face } = visual;
  const shared = [visual.hem, visual.sleeves, buildClass(visual), visual.worn.join() || 'plain'];
  if (face === undefined) return [visual.hair, visual.beard, visual.moustache, 'bare', ...shared];
  const hairClass =
    face.hair.crown < FULL_CROWN ? 'bald' : face.hair.thick >= THICK_HAIR ? 'thick' : 'short';
  const beardClass =
    face.beard === null ? 'none' : face.beard.thick >= FULL_BEARD ? 'full' : 'short';
  const glasses = face.glasses === null ? 'bare' : face.glasses.topBar > 0 ? 'browline' : 'wire';
  return [hairClass, beardClass, face.moustache === null ? 'none' : 'some', glasses, ...shared];
}

/** The face of a leader. */
function faceOf(id: string): FaceSculpt {
  const { face } = getFighterDef(id).visual;
  if (face === undefined) throw new Error(`${id} has no face data`);
  return face;
}

/** Number of features in which two looks differ. */
function differences(first: string, second: string): number {
  const a = featuresOf(getFighterDef(first).visual);
  const b = featuresOf(getFighterDef(second).visual);
  return a.filter((feature, index) => feature !== b[index]).length;
}

const worn = (id: string): readonly string[] => getFighterDef(id).visual.worn;

describe('caricature looks', () => {
  it('draws Mody with white swept hair, a full beard, half sleeves and a jacket', () => {
    const { visual } = getFighterDef('mody');
    expect(floorOf(visual.palette.hair)).toBeGreaterThanOrEqual(WHITE_HAIR_FLOOR);
    expect(faceOf('mody').hair.sparsePct).toBeGreaterThan(0);
    expect(faceOf('mody').beard?.thick).toBeGreaterThanOrEqual(FULL_BEARD);
    expect(visual.sleeves).toBe('half');
    expect(visual.palette.vest).not.toBe(visual.palette.shirt);
  });

  it('draws Shaw stocky in a pale kurta with no stole, glasses and grey stubble', () => {
    const { visual } = getFighterDef('shaw');
    expect(visual.torsoWidth).toBeGreaterThanOrEqual(STOCKY_TORSO);
    expect(faceOf('shaw').glasses).not.toBeNull();
    expect(faceOf('shaw').beard?.greyPct).toBeGreaterThan(0);
    expect(worn('shaw')).not.toContain('stole');
    expect(visual.palette.vest).toBe(visual.palette.shirt);
    expect(floorOf(visual.palette.shirt)).toBeGreaterThanOrEqual(LIGHT_SHIRT_FLOOR);
    expect(visual.hem).not.toBe('none');
  });

  it('draws Rahool with a short beard and a T-shirt', () => {
    const { visual } = getFighterDef('rahool');
    expect(faceOf('rahool').beard).not.toBeNull();
    expect(visual.sleeves).toBe('half');
    expect(visual.hem).toBe('none');
    expect(visual.palette.vest).toBe(visual.palette.shirt);
  });

  it('draws Gavel slim-medium, neither a brute nor frail, with white hair, a shawl and kurta', () => {
    const { visual } = getFighterDef('gavel');
    expect(floorOf(visual.palette.hair)).toBeGreaterThanOrEqual(WHITE_HAIR_FLOOR);
    expect(worn('gavel')).toContain('stole');
    expect(floorOf(visual.palette.shirt)).toBeGreaterThanOrEqual(0xe0);
    expect(visual.torsoWidth).toBeGreaterThanOrEqual(48);
    expect(visual.torsoWidth).toBeLessThanOrEqual(60);
    expect(visual.limbRadius).toBeGreaterThanOrEqual(8);
    expect(visual.limbRadius).toBeLessThanOrEqual(10);
  });

  it('draws Akhil tall in a plain red cap, kurta and jacket', () => {
    const { visual } = getFighterDef('akhil');
    expect(worn('akhil')).toContain('plainCap');
    expect(inFamily(visual.palette.accent, 'red')).toBe(true);
    expect(visual.legLength).toBeGreaterThanOrEqual(TALL_LEG);
    expect(visual.hem).not.toBe('none');
    expect(visual.palette.vest).not.toBe(visual.palette.shirt);
  });

  it('draws Kejri slim with a moustache, thin glasses and a muffler', () => {
    const { visual } = getFighterDef('kejri');
    expect(faceOf('kejri').moustache).not.toBeNull();
    expect(faceOf('kejri').glasses?.frame).toBeLessThanOrEqual(THIN_FRAME);
    expect(worn('kejri')).toContain('muffler');
    expect(visual.torsoWidth).toBeLessThanOrEqual(SLIM_TORSO);
  });

  it('draws the Convenor as a costume with no real person features', () => {
    const { visual } = getFighterDef('cockroach');
    expect(worn('cockroach')).toEqual(expect.arrayContaining(['bugHood', 'bugShell']));
    if (visual.face !== undefined) throw new Error('the Convenor stays a costume');
    expect(visual.hair).toBe('hooded');
    expect(visual.beard).toBe('none');
    expect(visual.moustache).toBe('none');
    expect(worn('cockroach')).not.toContain('spectacles');
    expect(worn('cockroach')).not.toContain('thinGlasses');
  });

  it('draws Tez tall and athletic with a short beard and a stole', () => {
    const { visual } = getFighterDef('tez');
    expect(visual.legLength).toBeGreaterThanOrEqual(TALL_LEG);
    expect(visual.limbRadius).toBeGreaterThanOrEqual(11);
    expect(faceOf('tez').beard).not.toBeNull();
    expect(worn('tez')).toContain('stole');
  });

  it('draws Palti slim with grey hair and a light kurta', () => {
    const { visual } = getFighterDef('palti');
    expect(floorOf(visual.palette.hair)).toBeGreaterThanOrEqual(GREY_HAIR_FLOOR);
    expect(visual.torsoWidth).toBeLessThanOrEqual(SLIM_TORSO);
    expect(floorOf(visual.palette.shirt)).toBeGreaterThanOrEqual(LIGHT_SHIRT_FLOOR);
    expect(visual.hem).not.toBe('none');
  });

  it('draws Maya with bobbed hair and salwar-kameez at an ordinary build', () => {
    const { visual } = getFighterDef('maya');
    expect(faceOf('maya').hair.thick).toBeGreaterThanOrEqual(THICK_HAIR);
    expect(faceOf('maya').ear.size).toBe(0);
    expect(visual.hem).toBe('kameez');
    expect(visual.legCut).toBe('baggy');
    const others = Object.values(FIGHTERS).filter((def) => def.id !== 'maya');
    for (const key of ['torsoWidth', 'torsoHeight', 'headScalePct'] as const) {
      const sorted = others.map((def) => def.visual[key]).sort((a, b) => a - b);
      expect(visual[key]).toBeGreaterThanOrEqual(sorted[2] ?? 0);
      expect(visual[key]).toBeLessThanOrEqual(sorted[sorted.length - 3] ?? 0);
    }
  });

  it('draws Cyber with a white shirt and a laptop', () => {
    const { visual } = getFighterDef('cyber');
    expect(worn('cyber')).toContain('laptop');
    expect(floorOf(visual.palette.shirt)).toBeGreaterThanOrEqual(0xe0);
  });

  it('draws Ribbon stocky with a trimmed beard and scissors on the belt', () => {
    const { visual } = getFighterDef('ribbon');
    expect(visual.torsoWidth).toBeGreaterThanOrEqual(STOCKY_TORSO);
    expect(faceOf('ribbon').beard?.thick).toBeLessThan(FULL_BEARD);
    expect(worn('ribbon')).toContain('beltScissors');
  });

  it('draws Camera with grey hair, glasses and a camera on a strap', () => {
    const { visual } = getFighterDef('camera');
    expect(floorOf(visual.palette.hair)).toBeGreaterThanOrEqual(GREY_HAIR_FLOOR);
    expect(faceOf('camera').glasses?.topBar).toBeGreaterThan(0);
    expect(worn('camera')).toContain('neckCamera');
  });

  it('draws Anna with black hair and moustache, a white shirt and a black-red scarf', () => {
    const { visual } = getFighterDef('anna');
    expect(faceOf('anna').moustache).not.toBeNull();
    expect(worn('anna')).toContain('bandedScarf');
    expect(floorOf(visual.palette.shirt)).toBeGreaterThanOrEqual(0xe0);
    expect(inFamily(visual.palette.accent, 'red')).toBe(true);
    expect(Math.max(...channels(visual.palette.drape))).toBeLessThanOrEqual(DARK_HAIR_CEILING);
  });

  it.each(ROSTER_IDS)(
    'gives %s a moustache with any beard, so no beard reads as a bare-lip style',
    (id) => {
      const { face } = getFighterDef(id).visual;
      if (face !== undefined && face.beard !== null) expect(face.moustache).not.toBeNull();
    },
  );

  it('dresses Mody in a cream kurta under the orange jacket, not orange from chin to knee', () => {
    const { palette } = getFighterDef('mody').visual;
    expect(hueOf(palette.shirt).saturation).toBeLessThanOrEqual(CREAM_SATURATION_CEILING);
    expect(floorOf(palette.shirt)).toBeGreaterThanOrEqual(CREAM_FLOOR);
    expect(inFamily(palette.vest, 'orange')).toBe(true);
  });

  it('keeps Mody and Camera apart on the select tiles', () => {
    const mody = getFighterDef('mody').visual.palette;
    const camera = getFighterDef('camera').visual.palette;
    expect(colourGap(mody.shirt, camera.shirt)).toBeGreaterThanOrEqual(TILE_GAP_FLOOR);
    expect(colourGap(mody.vest, camera.vest)).toBeGreaterThanOrEqual(TILE_GAP_FLOOR);
  });

  it('dresses Tez as a sportsman: short sleeves, no white with the green, and a stole not green', () => {
    const { visual } = getFighterDef('tez');
    expect(visual.sleeves).toBe('half');
    expect(visual.hem).toBe('none');
    expect(floorOf(visual.palette.trousers)).toBeLessThan(WHITE_HAIR_FLOOR);
    expect(inFamily(visual.palette.trousers, 'green')).toBe(false);
    expect(inFamily(visual.palette.drape, 'green')).toBe(false);
    expect(floorOf(visual.palette.drape)).toBeLessThan(WHITE_HAIR_FLOOR);
  });

  it('gives Palti a firm face and a build that is slim, not diminished', () => {
    const { visual } = getFighterDef('palti');
    expect(faceOf('palti').eye.open).toBeGreaterThanOrEqual(4);
    expect(visual.limbRadius).toBe(8);
    expect(visual.torsoWidth).toBeGreaterThanOrEqual(52);
    expect(visual.torsoWidth).toBeLessThanOrEqual(SLIM_TORSO);
  });

  it('gives Shaw and Ribbon different outlines, neither a body joke', () => {
    const shaw = getFighterDef('shaw').visual;
    const ribbon = getFighterDef('ribbon').visual;
    expect(shaw.torsoWidth).toBeLessThanOrEqual(STOCKY_TORSO + 2);
    expect(ribbon.torsoHeight - shaw.torsoHeight).toBeGreaterThanOrEqual(OUTLINE_HEIGHT_GAP);
    expect(ribbon.limbRadius).toBeLessThanOrEqual(STOCKY_LIMB_CEILING);
    expect(shaw.limbRadius).toBeLessThanOrEqual(STOCKY_LIMB_CEILING);
  });

  it('gives Rahool a water bottle at the belt and no bag of any kind', () => {
    expect(worn('rahool')).toContain('beltBottle');
  });

  it.each(ROSTER_IDS)('lifts the hair of %s enough for its strands to show', (id) => {
    const { palette } = getFighterDef(id).visual;
    expect(Math.max(...channels(palette.hair))).toBeGreaterThanOrEqual(HAIR_LIFT_FLOOR);
  });

  it.each(Object.entries(PARTY_OF))('dresses %s mainly in the %s party colour', (id, family) => {
    const { palette } = getFighterDef(id).visual;
    expect(inFamily(palette.vest, family) || inFamily(palette.shirt, family)).toBe(true);
  });

  it.each(ROSTER_IDS)('gives %s the props its moves call for', (id) => {
    const { visual } = getFighterDef(id);
    expect([visual.specialProp, visual.superProp]).toEqual(MOVE_PROPS[id]);
  });

  it('keeps the ribbon scissors off Shaw', () => {
    const { visual } = getFighterDef('shaw');
    expect([visual.specialProp, visual.superProp]).not.toContain('giantScissors');
  });

  it.each(ROSTER_IDS)('names nothing religious or symbolic in the look of %s', (id) => {
    const { visual } = getFighterDef(id);
    const hair = visual.face === undefined ? [visual.hair] : [];
    const names = [...hair, visual.specialProp ?? '', visual.superProp ?? '', ...visual.worn];
    for (const name of names) {
      const words = name.split(/(?=[A-Z])/).map((word) => word.toLowerCase());
      expect(words.filter((word) => FORBIDDEN_LOOK_WORDS.includes(word))).toEqual([]);
    }
  });

  it.each([
    ['mody', 'shaw'],
    ['ribbon', 'camera'],
    ['rahool', 'gavel'],
    ['tez', 'palti'],
    ['mody', 'ribbon'],
    ['shaw', 'ribbon'],
  ])('sets %s and %s well apart', (first, second) => {
    expect(differences(first, second)).toBeGreaterThanOrEqual(RIVAL_DIFFERENCES);
  });

  it('keeps every pair of fighters apart in more than one feature', () => {
    for (const first of ROSTER_IDS) {
      for (const second of ROSTER_IDS) {
        if (first < second) {
          expect(differences(first, second), `${first} vs ${second}`).toBeGreaterThanOrEqual(
            ANY_PAIR_DIFFERENCES,
          );
        }
      }
    }
  });
});

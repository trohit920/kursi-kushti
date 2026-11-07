import { describe, expect, it } from 'vitest';
import { defaultChoices, visualFromChoices } from '../../src/core/customFighter';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import type { FaceSculpt } from '../../src/core/faceTypes';

const LEADERS: readonly string[] = [
  'mody',
  'shaw',
  'rahool',
  'gavel',
  'akhil',
  'kejri',
  'tez',
  'palti',
  'maya',
  'cyber',
  'ribbon',
  'camera',
  'anna',
];
/** The natural body: legs plus torso, in world units, and how many of them a head may take. */
const BODY_FLOOR = 145;
const BODY_CEILING = 170;
/** What a viewer sees at match size, as traits that change the outline or the face's marks. */
const STOCKY_TORSO = 70;
const SLIM_MEDIUM_CEILING = 60;
/** One modest range of body: stocky is not a balloon, and lean is not frail. */
const NARROWEST_TORSO = 52;
const WIDEST_TORSO = 74;
const THINNEST_LIMB = 8;
const THICKEST_LIMB = 11;
const NARROWEST_SKULL = 74;
const WIDEST_SKULL = 90;
const NARROWEST_JAW = 64;
const WIDEST_JAW = 86;
const MIN_TRAIT_DIFFERENCES = 2;
/** Least and most of a measure any leader may have, so no one person is drawn apart from the rest. */
const BAND = {
  upperLip: [2, 4],
  lowerLip: [5, 8],
  noseWing: [15, 20],
  smile: [4, 7],
  open: [0, 4],
  fold: [0, 120],
} as const;
/** The BJP and leaders allied with it at the time of writing, for comparing how each side is drawn. */
const ALLIED: readonly string[] = ['mody', 'shaw', 'palti', 'cyber', 'ribbon'];
/** Least and most nose width against jaw width, and a nose's shortest length and roundest tip. */
const WING_TO_JAW = [0.2, 0.27] as const;
const SHORTEST_NOSE = 15;
const ROUNDEST_TIP = 15;
const SMILE_GAP = 0.5;
const GRIN_SHARE_GAP = 0.1;
/** No face measure, in hundredths of a head radius or of a radian, should leave this range. */
const MEASURE_LIMIT = 400;
/** The largest colour a measure may hold; colours are the one kind of number above the limit. */
const COLOR_KEYS: readonly string[] = ['color'];
/** A hairline runs at most one full turn of yaw, in hundredths of a radian either way. */
const HALF_TURN = 320;

/** Hair measures that a viewer reads as a different head. */
const FULL_CROWN = 157;
const THICK_HAIR = 12;
const PALE_HAIR = 0xc0;
const FULL_BEARD = 6;

/** The lowest of a colour's red, green and blue. */
function channelFloor(color: number): number {
  return Math.min(color >> 16, (color >> 8) & 0xff, color & 0xff);
}

/** Every measure in a face, however deep, leaving out colours. */
function measuresIn(value: unknown): number[] {
  if (typeof value === 'number') return [value];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value)
    .filter(([key]) => !COLOR_KEYS.includes(key))
    .flatMap(([, inner]) => measuresIn(inner));
}

/** Every key path in a face, with list contents left out. */
function shapeOf(value: unknown, path = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [path];
  return Object.entries(value).flatMap(([key, inner]) => shapeOf(inner, `${path}.${key}`));
}

/** The face of a pilot fighter. */
function faceOf(id: string): FaceSculpt {
  const { face } = getFighterDef(id).visual;
  if (face === undefined) throw new Error(`${id} has no face data`);
  return face;
}

describe('caricature face data', () => {
  it.each(LEADERS)('gives %s a sculpted face', (id) => {
    expect(getFighterDef(id).visual.face).toBeDefined();
  });

  it('leaves every other fighter on the existing head', () => {
    const others = Object.values(FIGHTERS).filter((def) => !LEADERS.includes(def.id));
    expect(others.length).toBeGreaterThan(0);
    for (const def of others) expect(def.visual.face).toBeUndefined();
  });

  it('never hands a sculpted face to a custom fighter, whatever style it starts on', () => {
    expect(visualFromChoices(defaultChoices()).face).toBeUndefined();
  });

  it.each(LEADERS)('stores %s as whole numbers that survive JSON', (id) => {
    const face = faceOf(id);
    expect(JSON.parse(JSON.stringify(face))).toEqual(face);
    for (const value of measuresIn(face)) {
      expect(Number.isInteger(value)).toBe(true);
      expect(Math.abs(value)).toBeLessThanOrEqual(MEASURE_LIMIT);
    }
  });

  it('describes both pilots with one system, so a later leader needs no special case', () => {
    const measures = (id: string) =>
      shapeOf(faceOf(id)).filter((path) => !/^\.(beard|moustache|glasses)/.test(path));
    expect(measures('mody')).toEqual(measures('kejri'));
  });

  it.each(LEADERS)('orders the hairline of %s by yaw across one turn', (id) => {
    const yaws = faceOf(id).hair.hairline.map(([yaw]) => yaw);
    expect(yaws).toEqual([...yaws].sort((a, b) => a - b));
    expect(Math.abs(yaws[0] ?? 0)).toBeLessThanOrEqual(HALF_TURN);
    expect(Math.abs(yaws[yaws.length - 1] ?? 0)).toBeLessThanOrEqual(HALF_TURN);
  });

  it('sets all leaders on one head scale, and one natural body system', () => {
    const scales = new Set(LEADERS.map((id) => getFighterDef(id).visual.headScalePct));
    expect(scales.size).toBe(1);
    for (const id of LEADERS) {
      const { torsoHeight, legLength } = getFighterDef(id).visual;
      expect(torsoHeight + legLength).toBeGreaterThanOrEqual(BODY_FLOOR);
      expect(torsoHeight + legLength).toBeLessThanOrEqual(BODY_CEILING);
    }
  });

  it('keeps stocky leaders stocky without brute limbs, and Gavel slim-medium', () => {
    for (const id of ['shaw', 'ribbon']) {
      const { torsoWidth, limbRadius } = getFighterDef(id).visual;
      expect(torsoWidth).toBeGreaterThanOrEqual(STOCKY_TORSO);
      expect(limbRadius).toBeLessThanOrEqual(THICKEST_LIMB);
    }
    expect(getFighterDef('gavel').visual.torsoWidth).toBeLessThanOrEqual(SLIM_MEDIUM_CEILING);
  });

  it('tells every pair of leaders apart on at least two match-size traits', () => {
    const traits = (id: string): readonly unknown[] => {
      const { visual } = getFighterDef(id);
      const face = faceOf(id);
      return [
        face.hair.crown < FULL_CROWN,
        face.hair.thick >= THICK_HAIR,
        channelFloor(visual.palette.hair) >= PALE_HAIR,
        face.beard === null ? 'none' : face.beard.thick >= FULL_BEARD ? 'full' : 'short',
        face.moustache !== null,
        face.glasses === null ? 'none' : face.glasses.topBar > 0 ? 'browline' : 'wire',
        visual.worn.includes('plainCap'),
        visual.palette.shirt,
        visual.palette.vest,
      ];
    };
    for (const first of LEADERS) {
      for (const second of LEADERS) {
        if (first === second) continue;
        const a = traits(first);
        const b = traits(second);
        const apart = a.filter((trait, index) => trait !== b[index]).length;
        expect(apart, `${first} and ${second}`).toBeGreaterThanOrEqual(MIN_TRAIT_DIFFERENCES);
      }
    }
  });

  it('keeps every leader in one modest range of body', () => {
    for (const id of LEADERS) {
      const { torsoWidth, limbRadius } = getFighterDef(id).visual;
      expect(torsoWidth, id).toBeGreaterThanOrEqual(NARROWEST_TORSO);
      expect(torsoWidth, id).toBeLessThanOrEqual(WIDEST_TORSO);
      expect(limbRadius, id).toBeGreaterThanOrEqual(THINNEST_LIMB);
      expect(limbRadius, id).toBeLessThanOrEqual(THICKEST_LIMB);
      const { skull, jaw } = faceOf(id);
      expect(skull.width, id).toBeGreaterThanOrEqual(NARROWEST_SKULL);
      expect(skull.width, id).toBeLessThanOrEqual(WIDEST_SKULL);
      expect(jaw.width, id).toBeGreaterThanOrEqual(NARROWEST_JAW);
      expect(jaw.width, id).toBeLessThanOrEqual(WIDEST_JAW);
    }
  });

  it.each(LEADERS)('holds the lips, nose and smile of %s to the one band for all', (id) => {
    const { lips, nose, crease } = faceOf(id);
    expect(lips.upper).toBeGreaterThanOrEqual(BAND.upperLip[0]);
    expect(lips.upper).toBeLessThanOrEqual(BAND.upperLip[1]);
    expect(lips.lower).toBeGreaterThanOrEqual(BAND.lowerLip[0]);
    expect(lips.lower).toBeLessThanOrEqual(BAND.lowerLip[1]);
    expect(nose.wing).toBeGreaterThanOrEqual(BAND.noseWing[0]);
    expect(nose.wing).toBeLessThanOrEqual(BAND.noseWing[1]);
    expect(lips.smile).toBeGreaterThanOrEqual(BAND.smile[0]);
    expect(lips.smile).toBeLessThanOrEqual(BAND.smile[1]);
    expect(lips.open).toBeLessThanOrEqual(BAND.open[1]);
    expect(crease.smile).toBeLessThanOrEqual(BAND.fold[1]);
  });

  it.each(LEADERS)('keeps the nose of %s in proportion to its jaw', (id) => {
    const { nose, jaw } = faceOf(id);
    expect(nose.wing / jaw.width).toBeGreaterThanOrEqual(WING_TO_JAW[0]);
    expect(nose.wing / jaw.width).toBeLessThanOrEqual(WING_TO_JAW[1]);
  });

  it('keeps no nose much shorter or more bulbous than the rest', () => {
    for (const id of LEADERS) {
      const { nose } = faceOf(id);
      expect(nose.length, id).toBeGreaterThanOrEqual(SHORTEST_NOSE);
      expect(nose.tip, id).toBeLessThanOrEqual(ROUNDEST_TIP);
    }
  });

  it('gives all 13 leaders one skin value, so tone follows no caste, region or party', () => {
    const skins = new Set(LEADERS.map((id) => getFighterDef(id).visual.palette.skin));
    expect(skins.size).toBe(1);
  });

  it('keeps expressions level between the ruling alliance and everyone else', () => {
    const others = LEADERS.filter((id) => !ALLIED.includes(id));
    const mean = (ids: readonly string[], value: (id: string) => number): number =>
      ids.reduce((sum, id) => sum + value(id), 0) / ids.length;
    const smile = (id: string): number => faceOf(id).lips.smile;
    const grin = (id: string): number => (faceOf(id).lips.open > 0 ? 1 : 0);
    expect(Math.abs(mean(ALLIED, smile) - mean(others, smile))).toBeLessThanOrEqual(SMILE_GAP);
    expect(Math.abs(mean(ALLIED, grin) - mean(others, grin))).toBeLessThanOrEqual(GRIN_SHARE_GAP);
  });

  it.each([
    ['gavel', 'Veteran'],
    ['ribbon', 'Steady Hand'],
  ])('calls the passive of %s %s', (id, name) => {
    expect(getFighterDef(id).passiveName).toBe(name);
  });

  it('cuts the jacket of the fighter known for one, and only for that fighter', () => {
    expect(getFighterDef('mody').visual.worn).toContain('closedJacket');
    expect(getFighterDef('kejri').visual.worn).not.toContain('closedJacket');
    expect(visualFromChoices(defaultChoices()).worn).not.toContain('closedJacket');
  });

  it('separates the two faces on the traits a cartoonist would draw', () => {
    const mody = faceOf('mody');
    const kejri = faceOf('kejri');
    expect(mody.beard).not.toBeNull();
    expect(kejri.beard).toBeNull();
    expect(kejri.moustache).not.toBeNull();
    expect(kejri.glasses).not.toBeNull();
    expect(mody.jaw.width).toBeGreaterThan(kejri.jaw.width);
    expect(mody.ear.size).toBeGreaterThan(kejri.ear.size);
    expect(kejri.glasses?.color).not.toBe(mody.glasses?.color);
  });
});

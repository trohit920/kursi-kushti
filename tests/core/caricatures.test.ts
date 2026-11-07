import { describe, expect, it } from 'vitest';
import { defaultChoices, visualFromChoices } from '../../src/core/customFighter';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import type { FaceSculpt } from '../../src/core/faceTypes';

const PILOTS: readonly string[] = [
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
const STOCKY_TORSO = 90;
const SLIM_MEDIUM_CEILING = 60;
const MIN_TRAIT_DIFFERENCES = 2;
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
  it.each(PILOTS)('gives %s a sculpted face', (id) => {
    expect(getFighterDef(id).visual.face).toBeDefined();
  });

  it('leaves every other fighter on the existing head', () => {
    const others = Object.values(FIGHTERS).filter((def) => !PILOTS.includes(def.id));
    expect(others.length).toBeGreaterThan(0);
    for (const def of others) expect(def.visual.face).toBeUndefined();
  });

  it('never hands a sculpted face to a custom fighter, whatever style it starts on', () => {
    expect(visualFromChoices(defaultChoices()).face).toBeUndefined();
  });

  it.each(PILOTS)('stores %s as whole numbers that survive JSON', (id) => {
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

  it.each(PILOTS)('orders the hairline of %s by yaw across one turn', (id) => {
    const yaws = faceOf(id).hair.hairline.map(([yaw]) => yaw);
    expect(yaws).toEqual([...yaws].sort((a, b) => a - b));
    expect(Math.abs(yaws[0] ?? 0)).toBeLessThanOrEqual(HALF_TURN);
    expect(Math.abs(yaws[yaws.length - 1] ?? 0)).toBeLessThanOrEqual(HALF_TURN);
  });

  it('sets all leaders on one head scale, and one natural body system', () => {
    const scales = new Set(PILOTS.map((id) => getFighterDef(id).visual.headScalePct));
    expect(scales.size).toBe(1);
    for (const id of PILOTS) {
      const { torsoHeight, legLength } = getFighterDef(id).visual;
      expect(torsoHeight + legLength).toBeGreaterThanOrEqual(BODY_FLOOR);
      expect(torsoHeight + legLength).toBeLessThanOrEqual(BODY_CEILING);
    }
  });

  it('keeps stocky leaders stocky without brute limbs, and Gavel slim-medium', () => {
    for (const id of ['shaw', 'ribbon']) {
      const { torsoWidth, limbRadius } = getFighterDef(id).visual;
      expect(torsoWidth).toBeGreaterThanOrEqual(STOCKY_TORSO);
      expect(limbRadius).toBeLessThanOrEqual(12);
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
    for (const first of PILOTS) {
      for (const second of PILOTS) {
        if (first === second) continue;
        const a = traits(first);
        const b = traits(second);
        const apart = a.filter((trait, index) => trait !== b[index]).length;
        expect(apart, `${first} and ${second}`).toBeGreaterThanOrEqual(MIN_TRAIT_DIFFERENCES);
      }
    }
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

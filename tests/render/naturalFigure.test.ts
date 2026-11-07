import { describe, expect, it } from 'vitest';
import { defaultChoices, visualFromChoices } from '../../src/core/customFighter';
import { BUILDS } from '../../src/core/data/customOptions';
import { FIGHTERS, getFighterDef } from '../../src/core/data/fighters';
import { CAMERA_MIN_BACK } from '../../src/render/cameraFraming';
import { naturalFigure } from '../../src/render/naturalFigure';

/** A plain figure must land in the range of the sculpted leaders, in world units. */
const LEADER_BODY_FLOOR = 120;
const LEADER_BODY_CEILING = 170;
/** Closer than this and two fighters at a round's start would not leave any floor in view. */
const CLOSEST_BACK = 8;
/** Farther than this and a sculpted face stays under about 70 pixels at 1280 x 720. */
const FARTHEST_MIN_BACK = 10;

describe('naturalFigure', () => {
  it('draws every leader exactly as the data says', () => {
    for (const def of Object.values(FIGHTERS)) {
      if (def.visual.face !== undefined) expect(naturalFigure(def.visual)).toBe(def.visual);
    }
  });

  it.each([
    ['the mascot', getFighterDef('cockroach').visual],
    ['a default creation', visualFromChoices(defaultChoices())],
  ])('brings %s to a natural body with a smaller head', (_name, visual) => {
    const figure = naturalFigure(visual);
    expect(figure.torsoHeight + figure.legLength).toBeGreaterThanOrEqual(LEADER_BODY_FLOOR);
    expect(figure.torsoHeight + figure.legLength).toBeLessThanOrEqual(LEADER_BODY_CEILING);
    expect(figure.headScalePct).toBeLessThan(visual.headScalePct);
  });

  it.each(BUILDS.map((build) => build.id))('keeps the %s creator build under the ceiling', (id) => {
    const figure = naturalFigure(visualFromChoices({ ...defaultChoices(), build: id }));
    expect(figure.torsoHeight + figure.legLength).toBeLessThanOrEqual(LEADER_BODY_CEILING);
  });

  it('leaves what a creation saved untouched', () => {
    const visual = visualFromChoices(defaultChoices());
    const saved = JSON.stringify(visual);
    naturalFigure(visual);
    expect(JSON.stringify(visual)).toBe(saved);
  });
});

describe('the match camera', () => {
  it('comes close enough for faces to read and no closer than the floor allows', () => {
    expect(CAMERA_MIN_BACK).toBeLessThanOrEqual(FARTHEST_MIN_BACK);
    expect(CAMERA_MIN_BACK).toBeGreaterThanOrEqual(CLOSEST_BACK);
  });
});

import { describe, expect, it } from 'vitest';
import { LANDSCAPE_STAGE, stageFraming } from '../../src/render/stageFraming';

const DUEL = [-0.25, 0.25] as const;
const SOLO = [0.64, 0.64] as const;
const PHONE_LANDSCAPE = 844 / 390;
const PHONE_PORTRAIT = 320 / 568;
/** Where the two fighters stand apart must clear both podiums, in scene units. */
const PODIUM_DIAMETER = 1.64;

describe('stageFraming', () => {
  it('leaves wide screens as they were', () => {
    expect(stageFraming(PHONE_LANDSCAPE, DUEL)).toEqual({ ...LANDSCAPE_STAGE, anchors: DUEL });
    expect(stageFraming(16 / 9, SOLO)).toEqual({ ...LANDSCAPE_STAGE, anchors: SOLO });
  });

  it('pulls back on a tall screen so a pair stands apart instead of filling the width', () => {
    const framing = stageFraming(PHONE_PORTRAIT, DUEL);
    const halfWidth = (framing.visibleHeight * PHONE_PORTRAIT) / 2;
    const apart = (framing.anchors[1] - framing.anchors[0]) * halfWidth;
    expect(apart).toBeGreaterThanOrEqual(PODIUM_DIAMETER);
    expect(framing.visibleHeight).toBeGreaterThan(LANDSCAPE_STAGE.visibleHeight);
  });

  it('lifts the floor on a tall screen, clear of the roster', () => {
    const framing = stageFraming(PHONE_PORTRAIT, DUEL);
    expect(framing.groundFraction).toBeGreaterThan(LANDSCAPE_STAGE.groundFraction);
  });

  it('centres a lone preview on a tall screen, where its side position would be off screen', () => {
    const framing = stageFraming(PHONE_PORTRAIT, SOLO);
    expect(framing.anchors).toEqual([0, 0]);
  });

  it('stands a lone preview in the band above the option rows on a tall screen', () => {
    const framing = stageFraming(PHONE_PORTRAIT, SOLO);
    expect(framing.groundFraction).toBeGreaterThan(0.6);
  });

  it('keeps every framing inside the canvas', () => {
    for (const aspect of [0.45, 0.56, 0.75, 1, 1.33, 1.78, 2.4]) {
      for (const anchors of [DUEL, SOLO]) {
        const framing = stageFraming(aspect, anchors);
        expect(framing.groundFraction).toBeGreaterThan(0);
        expect(framing.groundFraction).toBeLessThan(1);
        expect(framing.visibleHeight).toBeGreaterThanOrEqual(LANDSCAPE_STAGE.visibleHeight);
      }
    }
  });
});

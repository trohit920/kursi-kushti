import { describe, expect, it } from 'vitest';
import {
  FINISHES,
  type Finish,
  SKIN_FALLOFF_TINT,
  WEAVE_AS_STRANDS,
} from '../../src/render/figureMaterial';

const ALL = Object.keys(FINISHES) as Finish[];
/** A skin tint further than this from neutral would stop reading as the colour in the palette. */
const NARROW_RANGE = 0.15;

describe('figure finishes', () => {
  it.each(ALL)('%s has a roughness a light can work with', (finish) => {
    const { roughness, metalness } = FINISHES[finish];
    expect(roughness).toBeGreaterThan(0.1);
    expect(roughness).toBeLessThanOrEqual(1);
    expect(metalness).toBeGreaterThanOrEqual(0);
    expect(metalness).toBeLessThanOrEqual(1);
  });

  it('reads as a vinyl figure: cloth rough, skin satin, hair with a sheen', () => {
    expect(FINISHES.cloth.roughness).toBeGreaterThan(FINISHES.skin.roughness);
    expect(FINISHES.skin.roughness).toBeGreaterThan(FINISHES.hair.roughness);
    expect(FINISHES.cloth.sheen).toBeGreaterThan(0);
    expect(FINISHES.hair.weave).toBe(WEAVE_AS_STRANDS);
    expect(FINISHES.cloth.weave).toBeGreaterThan(0);
    expect(FINISHES.skin.weave).toBe(0);
  });

  it('only skin scatters light', () => {
    for (const finish of ALL) {
      expect(FINISHES[finish].scatter > 0).toBe(finish === 'skin');
    }
  });

  it('keeps the skin fall-off tint in a narrow range, so a skin tone stays itself', () => {
    for (const channel of SKIN_FALLOFF_TINT) {
      expect(Math.abs(channel - 1)).toBeLessThanOrEqual(NARROW_RANGE);
    }
  });
});

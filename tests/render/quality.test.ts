import { describe, expect, it } from 'vitest';
import {
  crowdSeatsShown,
  DEFAULT_QUALITY_TIER,
  isQualityTier,
  pixelRatioFor,
  QUALITY_TIER_ORDER,
  QUALITY_TIERS,
  usesBlobShadows,
} from '../../src/render/quality';

const HIGH_SHADOW_MAP = 2048;

describe('quality tiers', () => {
  it('has high, medium and low, best first, and starts on high', () => {
    expect(QUALITY_TIER_ORDER).toEqual(['high', 'medium', 'low']);
    expect(DEFAULT_QUALITY_TIER).toBe('high');
  });

  it('gives the key light a 2048 map on high and less on each lower tier', () => {
    expect(QUALITY_TIERS.high.shadowMapSize).toBe(HIGH_SHADOW_MAP);
    expect(QUALITY_TIERS.medium.shadowMapSize).toBeLessThan(HIGH_SHADOW_MAP);
    expect(QUALITY_TIERS.low.shadowMapSize).toBeLessThan(QUALITY_TIERS.medium.shadowMapSize);
  });

  it.each(['maxPixelRatio', 'crowdDensity', 'textureSize', 'envIntensity', 'anisotropy'] as const)(
    'never raises %s going down a tier',
    (field) => {
      expect(QUALITY_TIERS.medium[field]).toBeLessThanOrEqual(QUALITY_TIERS.high[field]);
      expect(QUALITY_TIERS.low[field]).toBeLessThanOrEqual(QUALITY_TIERS.medium[field]);
    },
  );

  it.each(QUALITY_TIER_ORDER)('keeps %s in sensible ranges', (tier) => {
    const config = QUALITY_TIERS[tier];
    expect(config.maxPixelRatio).toBeGreaterThanOrEqual(1);
    expect(config.crowdDensity).toBeGreaterThan(0);
    expect(config.crowdDensity).toBeLessThanOrEqual(1);
    expect(config.envIntensity).toBeGreaterThan(0);
    expect(Math.log2(config.textureSize) % 1).toBe(0);
    expect(config.shadowMapSize === 0 || Math.log2(config.shadowMapSize) % 1 === 0).toBe(true);
  });

  it('shows real shadows or blobs, never neither', () => {
    expect(usesBlobShadows(QUALITY_TIERS.high)).toBe(false);
    expect(usesBlobShadows(QUALITY_TIERS.medium)).toBe(false);
    expect(usesBlobShadows(QUALITY_TIERS.low)).toBe(true);
  });

  it('drops the x-ray silhouette only at the bottom, where rings are the fallback', () => {
    expect(QUALITY_TIERS.high.xray).toBe(true);
    expect(QUALITY_TIERS.medium.xray).toBe(true);
    expect(QUALITY_TIERS.low.xray).toBe(false);
  });

  it.each([
    [1, 2, 1],
    [3, 2, 2],
    [1.5, 1, 1],
    [0, 2, 1],
  ])('turns a device ratio of %d under a cap of %d into %d', (device, cap, expected) => {
    const config = { ...QUALITY_TIERS.high, maxPixelRatio: cap };
    expect(pixelRatioFor(config, device)).toBe(expected);
  });

  it.each([
    [100, 1, 100],
    [100, 0.45, 45],
    [3, 0.5, 2],
    [0, 0.5, 0],
    [1, 0.01, 1],
  ])('shows of %d seats at density %d exactly %d', (total, density, expected) => {
    expect(crowdSeatsShown(total, density)).toBe(expected);
  });

  it.each([
    ['high', true],
    ['low', true],
    ['ultra', false],
    [undefined, false],
    [2, false],
  ])('recognises %s as a tier: %s', (value, expected) => {
    expect(isQualityTier(value)).toBe(expected);
  });
});

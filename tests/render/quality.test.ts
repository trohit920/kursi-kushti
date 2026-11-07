import { describe, expect, it } from 'vitest';
import {
  capForDevice,
  crowdSeatsShown,
  DEFAULT_QUALITY_TIER,
  isQualityTier,
  pixelRatioFor,
  QUALITY_TIER_ORDER,
  QUALITY_TIERS,
  startingTier,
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

  it('draws medium and low below the device resolution even at a ratio of one', () => {
    expect(pixelRatioFor(QUALITY_TIERS.high, 1)).toBe(1);
    expect(pixelRatioFor(QUALITY_TIERS.medium, 1)).toBeLessThan(1);
    expect(pixelRatioFor(QUALITY_TIERS.low, 1)).toBeLessThan(
      pixelRatioFor(QUALITY_TIERS.medium, 1),
    );
  });

  it('refreshes medium shadows less often than high, and low has none to refresh', () => {
    expect(QUALITY_TIERS.high.shadowEvery).toBe(1);
    expect(QUALITY_TIERS.medium.shadowEvery).toBeGreaterThan(1);
    expect(QUALITY_TIERS.low.shadowMapSize).toBe(0);
  });

  it.each([
    [{ deviceMemoryGb: 16, cores: 12, coarsePointer: false, pixelRatio: 1 }, 'high'],
    [{ deviceMemoryGb: null, cores: 12, coarsePointer: false, pixelRatio: 1 }, 'high'],
    [{ deviceMemoryGb: 8, cores: 8, coarsePointer: false, pixelRatio: 2 }, 'medium'],
    [{ deviceMemoryGb: 4, cores: 8, coarsePointer: false, pixelRatio: 1 }, 'medium'],
    [{ deviceMemoryGb: null, cores: 4, coarsePointer: false, pixelRatio: 1 }, 'medium'],
    [{ deviceMemoryGb: 2, cores: 8, coarsePointer: false, pixelRatio: 1 }, 'low'],
    [{ deviceMemoryGb: 8, cores: 8, coarsePointer: true, pixelRatio: 3 }, 'low'],
    [{ deviceMemoryGb: null, cores: null, coarsePointer: true, pixelRatio: 3 }, 'low'],
    [{ deviceMemoryGb: 3, cores: 8, coarsePointer: true, pixelRatio: 2 }, 'low'],
    [{ deviceMemoryGb: 8, cores: 4, coarsePointer: true, pixelRatio: 2 }, 'low'],
  ] as const)('starts %o on %s', (hints, expected) => {
    expect(startingTier(hints)).toBe(expected);
  });

  it('caps a phone at a ratio of two and 1024 shadows, on any tier', () => {
    const phone = { deviceMemoryGb: 8, cores: 8, coarsePointer: true, pixelRatio: 3 };
    const capped = capForDevice(QUALITY_TIERS.high, phone);
    expect(capped.maxPixelRatio).toBeLessThanOrEqual(2);
    expect(capped.shadowMapSize).toBe(1024);
    expect(capForDevice(QUALITY_TIERS.low, phone).shadowMapSize).toBe(0);
  });

  it('draws a phone on low sharper than a desktop on low, up to a ratio of 1.5', () => {
    const phone = { deviceMemoryGb: null, cores: 4, coarsePointer: true, pixelRatio: 3 };
    const low = capForDevice(QUALITY_TIERS.low, phone);
    expect(low.maxPixelRatio).toBe(1.5);
    expect(pixelRatioFor(low, 3)).toBeGreaterThan(pixelRatioFor(QUALITY_TIERS.low, 3));
    expect(pixelRatioFor(low, 3)).toBeLessThanOrEqual(1.5);
  });

  it('keeps the maps of a phone small on any tier', () => {
    const phone = { deviceMemoryGb: 8, cores: 8, coarsePointer: true, pixelRatio: 3 };
    expect(capForDevice(QUALITY_TIERS.high, phone).textureSize).toBe(512);
    expect(capForDevice(QUALITY_TIERS.low, phone).textureSize).toBe(QUALITY_TIERS.low.textureSize);
  });

  it.each([true, false])(
    'thins the crowd first on low memory, coarse pointer %s',
    (coarsePointer) => {
      const hints = { deviceMemoryGb: 2, cores: 8, coarsePointer, pixelRatio: 2 };
      const tight = capForDevice(QUALITY_TIERS.low, hints);
      expect(tight.crowdDensity).toBeLessThan(QUALITY_TIERS.low.crowdDensity);
      expect(tight.crowdDensity).toBeGreaterThan(0);
    },
  );

  it('leaves a desktop alone', () => {
    const desktop = { deviceMemoryGb: 16, cores: 12, coarsePointer: false, pixelRatio: 2 };
    expect(capForDevice(QUALITY_TIERS.high, desktop)).toEqual(QUALITY_TIERS.high);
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

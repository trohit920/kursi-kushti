import { describe, expect, it } from 'vitest';
import { ARENA_IDS } from '../../src/core/matchTypes';
import { mapsForArena } from '../../src/render/arenaMaps';
import { ByteBudgetCache } from '../../src/render/byteBudgetCache';
import { paintedMapBudget, QUALITY_TIERS } from '../../src/render/quality';

describe('ByteBudgetCache', () => {
  it('keeps what fits', () => {
    const cache = new ByteBudgetCache<string>(() => 10);
    cache.set('a', 'A', 4);
    cache.set('b', 'B', 6);
    expect(cache.get('a')).toBe('A');
    expect(cache.get('b')).toBe('B');
    expect(cache.bytes()).toBe(10);
  });

  it('lets go of the longest unused first when over budget', () => {
    const cache = new ByteBudgetCache<string>(() => 10);
    cache.set('a', 'A', 4);
    cache.set('b', 'B', 4);
    expect(cache.get('a')).toBe('A');
    cache.set('c', 'C', 4);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe('A');
    expect(cache.get('c')).toBe('C');
    expect(cache.bytes()).toBe(8);
  });

  it('counts a replaced entry once', () => {
    const cache = new ByteBudgetCache<string>(() => 10);
    cache.set('a', 'A', 8);
    cache.set('a', 'A2', 2);
    expect(cache.bytes()).toBe(2);
    expect(cache.get('a')).toBe('A2');
  });

  it('keeps the newest even if it alone is over budget, as it is about to be used', () => {
    const cache = new ByteBudgetCache<string>(() => 10);
    cache.set('a', 'A', 4);
    cache.set('big', 'B', 40);
    expect(cache.get('big')).toBe('B');
    expect(cache.get('a')).toBeUndefined();
  });
});

describe('ByteBudgetCache holds', () => {
  it('never lets go of what a match start is holding', () => {
    const cache = new ByteBudgetCache<string>(() => 10);
    cache.set('held', 'H', 6);
    cache.hold('held');
    cache.set('b', 'B', 4);
    cache.set('c', 'C', 8);
    expect(cache.get('held')).toBe('H');
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe('C');
  });

  it('counts holds, and a released entry can go again', () => {
    const cache = new ByteBudgetCache<string>(() => 10);
    cache.set('a', 'A', 8);
    cache.hold('a');
    cache.hold('a');
    cache.release('a');
    cache.set('b', 'B', 8);
    expect(cache.get('a')).toBe('A');
    cache.release('a');
    cache.set('c', 'C', 8);
    expect(cache.get('a')).toBeUndefined();
  });

  it('keeps a hold made before the entry arrives', () => {
    const cache = new ByteBudgetCache<string>(() => 4);
    cache.hold('soon');
    cache.set('soon', 'S', 4);
    cache.set('other', 'O', 4);
    expect(cache.get('soon')).toBe('S');
  });
});

describe('paintedMapBudget', () => {
  const desktop = { deviceMemoryGb: 16, cores: 12, coarsePointer: false, pixelRatio: 1 };
  const phone = { deviceMemoryGb: null, cores: 4, coarsePointer: true, pixelRatio: 3 };
  const BYTES_PER_TEXEL_ALL_MAPS = 12;

  /** Bytes of every map of every arena at a texture size, each kind and size once. */
  function allMapBytes(textureSize: number): number {
    const requests = ARENA_IDS.flatMap((arena) => mapsForArena(arena, textureSize));
    const unique = new Map(requests.map((one) => [`${one.kind}:${one.size}`, one.size]));
    return [...unique.values()].reduce(
      (sum, size) => sum + size * size * BYTES_PER_TEXEL_ALL_MAPS,
      0,
    );
  }

  it('holds every map of every arena on a desktop at high, which needs far more than a phone', () => {
    expect(paintedMapBudget(desktop)).toBeGreaterThanOrEqual(
      allMapBytes(QUALITY_TIERS.high.textureSize),
    );
  });

  it('bounds a phone, with room for every arena at its largest tier', () => {
    expect(Number.isFinite(paintedMapBudget(phone))).toBe(true);
    expect(paintedMapBudget(phone)).toBeGreaterThanOrEqual(allMapBytes(512));
  });

  it('bounds a low-memory desktop', () => {
    expect(Number.isFinite(paintedMapBudget({ ...desktop, deviceMemoryGb: 2 }))).toBe(true);
  });

  it('is open before the device is known', () => {
    expect(paintedMapBudget(null)).toBe(Number.POSITIVE_INFINITY);
  });
});

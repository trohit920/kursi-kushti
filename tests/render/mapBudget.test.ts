import { describe, expect, it } from 'vitest';
import { ByteBudgetCache } from '../../src/render/byteBudgetCache';

describe('ByteBudgetCache', () => {
  it('keeps what fits', () => {
    const cache = new ByteBudgetCache<string>(10);
    cache.set('a', 'A', 4);
    cache.set('b', 'B', 6);
    expect(cache.get('a')).toBe('A');
    expect(cache.get('b')).toBe('B');
    expect(cache.bytes()).toBe(10);
  });

  it('lets go of the longest unused first when over budget', () => {
    const cache = new ByteBudgetCache<string>(10);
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
    const cache = new ByteBudgetCache<string>(10);
    cache.set('a', 'A', 8);
    cache.set('a', 'A2', 2);
    expect(cache.bytes()).toBe(2);
    expect(cache.get('a')).toBe('A2');
  });

  it('keeps the newest even if it alone is over budget, as it is about to be used', () => {
    const cache = new ByteBudgetCache<string>(10);
    cache.set('a', 'A', 4);
    cache.set('big', 'B', 40);
    expect(cache.get('big')).toBe('B');
    expect(cache.get('a')).toBeUndefined();
  });
});

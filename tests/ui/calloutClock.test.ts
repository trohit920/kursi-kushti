import { describe, expect, it } from 'vitest';
import { CalloutClock } from '../../src/ui/calloutClock';

describe('CalloutClock', () => {
  it('fires a callback once its time has passed, and only once', () => {
    const clock = new CalloutClock();
    const fired: string[] = [];
    clock.schedule(100, () => fired.push('a'));
    clock.advance(99);
    expect(fired).toEqual([]);
    clock.advance(1);
    clock.advance(500);
    expect(fired).toEqual(['a']);
  });

  it('does not move while no time is advanced, which is what a pause is', () => {
    const clock = new CalloutClock();
    const fired: string[] = [];
    clock.schedule(100, () => fired.push('a'));
    clock.advance(60);
    clock.advance(0);
    clock.advance(0);
    expect(fired).toEqual([]);
    clock.advance(40);
    expect(fired).toEqual(['a']);
  });

  it('cancels one timer and clears all of them', () => {
    const clock = new CalloutClock();
    const fired: string[] = [];
    const id = clock.schedule(10, () => fired.push('a'));
    clock.schedule(10, () => fired.push('b'));
    clock.cancel(id);
    clock.advance(10);
    expect(fired).toEqual(['b']);
    clock.schedule(10, () => fired.push('c'));
    clock.clear();
    clock.advance(10);
    expect(fired).toEqual(['b']);
    expect(clock.pending()).toBe(0);
  });

  it('lets a callback schedule another without running it early', () => {
    const clock = new CalloutClock();
    const fired: string[] = [];
    clock.schedule(10, () => {
      fired.push('first');
      clock.schedule(10, () => fired.push('second'));
    });
    clock.advance(10);
    expect(fired).toEqual(['first']);
    clock.advance(10);
    expect(fired).toEqual(['first', 'second']);
  });

  it('ignores negative or non-finite time', () => {
    const clock = new CalloutClock();
    const fired: string[] = [];
    clock.schedule(10, () => fired.push('a'));
    clock.advance(-50);
    clock.advance(Number.NaN);
    expect(fired).toEqual([]);
    clock.advance(10);
    expect(fired).toEqual(['a']);
  });
});

import { describe, expect, it } from 'vitest';
import {
  isTouchEnvironment,
  NO_STICK,
  type StickDirs,
  shouldShowRotatePrompt,
  stickDirections,
} from '../../src/input/touch';

const RADIUS = 100;
const only = (patch: Partial<StickDirs>): StickDirs => ({ ...NO_STICK, ...patch });

describe('shouldShowRotatePrompt', () => {
  it.each([
    [390, 844, true, true],
    [844, 390, true, false],
    [390, 844, false, false],
    [800, 800, true, false],
    [667, 375, true, false],
  ])('%ix%i touch=%s gives %s', (width, height, isTouch, expected) => {
    expect(shouldShowRotatePrompt(width, height, isTouch)).toBe(expected);
  });
});

describe('isTouchEnvironment', () => {
  it('is true for a coarse pointer or a first touch seen', () => {
    expect(isTouchEnvironment(true, false)).toBe(true);
    expect(isTouchEnvironment(false, true)).toBe(true);
    expect(isTouchEnvironment(false, false)).toBe(false);
  });
});

describe('stickDirections', () => {
  it('is idle inside the dead zone', () => {
    expect(stickDirections(NO_STICK, 10, -10, RADIUS)).toEqual(NO_STICK);
    expect(stickDirections(NO_STICK, 0, 0, RADIUS)).toEqual(NO_STICK);
  });

  it.each([
    [80, 0, only({ right: true })],
    [-80, 0, only({ left: true })],
    [0, -80, only({ up: true })],
    [0, 80, only({ down: true })],
    [60, -60, only({ right: true, up: true })],
    [-60, -60, only({ left: true, up: true })],
    [-60, 60, only({ left: true, down: true })],
    [60, 60, only({ right: true, down: true })],
  ])('maps a push of (%i, %i) to eight-way directions', (dx, dy, expected) => {
    expect(stickDirections(NO_STICK, dx, dy, RADIUS)).toEqual(expected);
  });

  it('does not add a sideways key for a small wobble on a straight push', () => {
    expect(stickDirections(NO_STICK, 15, -80, RADIUS)).toEqual(only({ up: true }));
  });

  it('keeps a direction until the thumb is clearly back, so the edge does not flicker', () => {
    const held = stickDirections(NO_STICK, 80, 0, RADIUS);
    expect(stickDirections(held, 25, 0, RADIUS)).toEqual(only({ right: true }));
    expect(stickDirections(held, 10, 0, RADIUS)).toEqual(NO_STICK);
  });

  it('works with a push far beyond the radius', () => {
    expect(stickDirections(NO_STICK, 900, 0, RADIUS)).toEqual(only({ right: true }));
  });
});

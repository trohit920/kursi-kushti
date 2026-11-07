import { describe, expect, it } from 'vitest';
import {
  hotseatNeedsDevices,
  NO_STICK,
  type StickDirs,
  shouldOfferLandscapeHint,
  stickDirections,
  TouchState,
} from '../../src/input/touch';

const RADIUS = 100;
const only = (patch: Partial<StickDirs>): StickDirs => ({ ...NO_STICK, ...patch });

describe('shouldOfferLandscapeHint', () => {
  const upright = { width: 390, height: 844 };

  it.each([
    ['a phone held upright in the menus', upright, true, false, false, true],
    ['a phone held sideways', { width: 844, height: 390 }, true, false, false, false],
    ['a desktop in a tall window', upright, false, false, false, false],
    ['a square screen', { width: 800, height: 800 }, true, false, false, false],
    ['a phone that has seen it once', upright, true, true, false, false],
    ['a running match, which it must never touch', upright, true, false, true, false],
  ])('for %s', (_name, size, coarse, seen, matchRunning, expected) => {
    expect(shouldOfferLandscapeHint(size, coarse, seen, matchRunning)).toBe(expected);
  });
});

describe('TouchState', () => {
  it('follows the last pointer kind used, so a hybrid can go back to the mouse', () => {
    const state = new TouchState(false);
    expect(state.isTouch()).toBe(false);
    state.pointer('touch');
    expect(state.isTouch()).toBe(true);
    state.pointer('mouse');
    expect(state.isTouch()).toBe(false);
    state.pointer('touch');
    expect(state.isTouch()).toBe(true);
  });

  it('uses the primary pointer until a pointer has been used', () => {
    expect(new TouchState(true).isTouch()).toBe(true);
    expect(new TouchState(false).isTouch()).toBe(false);
  });

  it('lets a mouse override a coarse primary pointer, and a pen count as a mouse', () => {
    const state = new TouchState(true);
    state.pointer('mouse');
    expect(state.isTouch()).toBe(false);
    state.pointer('pen');
    expect(state.isTouch()).toBe(false);
  });

  it('keeps the coarse primary pointer apart from the last-used kind', () => {
    const state = new TouchState(false);
    state.pointer('touch');
    expect(state.isCoarsePrimary()).toBe(false);
    state.setCoarse(true);
    expect(state.isCoarsePrimary()).toBe(true);
  });

  it('reports a change only when something it exposes changed', () => {
    const state = new TouchState(false);
    expect(state.pointer('mouse')).toBe(false);
    expect(state.pointer('touch')).toBe(true);
    expect(state.pointer('touch')).toBe(false);
    expect(state.keyPressed()).toBe(true);
    expect(state.keyPressed()).toBe(false);
    expect(state.keyboardUsed()).toBe(true);
    expect(state.setCoarse(false)).toBe(false);
    expect(state.setCoarse(true)).toBe(true);
  });
});

describe('hotseatNeedsDevices', () => {
  it.each([
    [true, 0, false, true],
    [true, 1, false, true],
    [true, 2, false, false],
    [true, 0, true, false],
    [false, 0, false, false],
  ])('touch=%s pads=%i keyboard=%s gives %s', (touch, pads, keyboard, expected) => {
    expect(hotseatNeedsDevices(touch, pads, keyboard)).toBe(expected);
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

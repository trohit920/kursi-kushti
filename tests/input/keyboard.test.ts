import { describe, expect, it } from 'vitest';
import { type InputFrame, NO_INPUT } from '../../src/core/types';
import {
  applyKeyEvent,
  clearHeld,
  framesFromHeld,
  KEY_LAYOUTS,
  KeyboardInput,
} from '../../src/input/keyboard';

const PLAYER_ONE_KEYS: ReadonlyArray<[string, keyof InputFrame]> = [
  ['KeyA', 'left'],
  ['KeyD', 'right'],
  ['KeyW', 'jump'],
  ['Space', 'jump'],
  ['KeyJ', 'punch'],
  ['KeyK', 'kick'],
  ['KeyL', 'special'],
  ['KeyI', 'super'],
  ['ShiftLeft', 'parry'],
];

const PLAYER_TWO_KEYS: ReadonlyArray<[string, keyof InputFrame]> = [
  ['ArrowLeft', 'left'],
  ['ArrowRight', 'right'],
  ['ArrowUp', 'jump'],
  ['Comma', 'punch'],
  ['Period', 'kick'],
  ['Slash', 'special'],
  ['Semicolon', 'super'],
  ['ShiftRight', 'parry'],
];

describe('framesFromHeld', () => {
  it.each(PLAYER_ONE_KEYS)('maps %s to %s for player 1', (code, button) => {
    expect(framesFromHeld(new Set([code]), KEY_LAYOUTS[0])).toEqual({
      ...NO_INPUT,
      [button]: true,
    });
  });

  it.each(PLAYER_TWO_KEYS)('maps %s to %s for player 2', (code, button) => {
    expect(framesFromHeld(new Set([code]), KEY_LAYOUTS[1])).toEqual({
      ...NO_INPUT,
      [button]: true,
    });
  });

  it('ignores the other player keys and unmapped keys', () => {
    const held = new Set(['ArrowLeft', 'KeyZ']);
    expect(framesFromHeld(held, KEY_LAYOUTS[0])).toEqual(NO_INPUT);
  });

  it('reports several buttons held together', () => {
    const frame = framesFromHeld(new Set(['KeyD', 'KeyJ']), KEY_LAYOUTS[0]);
    expect(frame).toEqual({ ...NO_INPUT, right: true, punch: true });
  });
});

describe('applyKeyEvent', () => {
  it('adds on key down and removes on key up without mutating the input', () => {
    const before: ReadonlySet<string> = new Set(['KeyA']);
    const down = applyKeyEvent(before, 'KeyJ', true);
    expect([...down].sort()).toEqual(['KeyA', 'KeyJ']);
    expect([...before]).toEqual(['KeyA']);
    expect([...applyKeyEvent(down, 'KeyA', false)]).toEqual(['KeyJ']);
  });

  it('treats auto-repeat key downs and stray key ups as no change', () => {
    const held = applyKeyEvent(new Set(['KeyA']), 'KeyA', true);
    expect([...held]).toEqual(['KeyA']);
    expect([...applyKeyEvent(held, 'KeyZ', false)]).toEqual(['KeyA']);
  });
});

describe('clearHeld', () => {
  it('produces NO_INPUT for both layouts', () => {
    expect(framesFromHeld(clearHeld(), KEY_LAYOUTS[0])).toEqual(NO_INPUT);
    expect(framesFromHeld(clearHeld(), KEY_LAYOUTS[1])).toEqual(NO_INPUT);
  });
});

describe('KeyboardInput', () => {
  it('reports held keys on every read until they are released', () => {
    const keyboard = new KeyboardInput();
    keyboard.handleKey('KeyD', true);
    expect([...keyboard.read()]).toEqual(['KeyD']);
    expect([...keyboard.read()]).toEqual(['KeyD']);
    keyboard.handleKey('KeyD', false);
    expect([...keyboard.read()]).toEqual([]);
  });

  it('keeps a tap released between reads for exactly one read', () => {
    const keyboard = new KeyboardInput();
    keyboard.handleKey('KeyJ', true);
    keyboard.handleKey('KeyJ', false);
    expect([...keyboard.read()]).toEqual(['KeyJ']);
    expect([...keyboard.read()]).toEqual([]);
  });

  it('forgets held keys and pending taps on release-all', () => {
    const keyboard = new KeyboardInput();
    keyboard.handleKey('KeyD', true);
    keyboard.handleKey('KeyJ', true);
    keyboard.handleKey('KeyJ', false);
    keyboard.releaseAll();
    expect([...keyboard.read()]).toEqual([]);
  });
});

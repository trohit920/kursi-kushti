import { describe, expect, it } from 'vitest';
import { type InputFrame, NO_INPUT } from '../../src/core/types';
import {
  applyKeyEvent,
  clearHeld,
  framesFromHeld,
  isGameKey,
  KEY_LAYOUTS,
  KeyboardInput,
} from '../../src/input/keyboard';

const PLAYER_ONE_KEYS: ReadonlyArray<[string, keyof InputFrame]> = [
  ['KeyA', 'left'],
  ['KeyD', 'right'],
  ['KeyW', 'up'],
  ['KeyS', 'down'],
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
  ['ArrowUp', 'up'],
  ['ArrowDown', 'down'],
  ['Enter', 'jump'],
  ['NumpadEnter', 'jump'],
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

describe('KEY_LAYOUTS', () => {
  const codes = KEY_LAYOUTS.flatMap((layout) => Object.values(layout).flat());

  it('never binds two actions, or two players, to one key', () => {
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('binds W to walking only, so it no longer jumps', () => {
    const frame = framesFromHeld(new Set(['KeyW']), KEY_LAYOUTS[0]);
    expect(frame).toEqual({ ...NO_INPUT, up: true });
  });

  it('binds no Ctrl, Alt or Meta key: Ctrl held with the other player on W closes the tab', () => {
    for (const code of codes) expect(code).not.toMatch(/^(Control|Alt|Meta|OS)/);
  });

  it('knows the keys of both players, and no others', () => {
    for (const code of codes) expect(isGameKey(code)).toBe(true);
    for (const code of ['Tab', 'F5', 'Escape', 'KeyZ']) expect(isGameKey(code)).toBe(false);
  });

  it('reports a diagonal as two directions', () => {
    const frame = framesFromHeld(new Set(['KeyW', 'KeyD']), KEY_LAYOUTS[0]);
    expect(frame).toEqual({ ...NO_INPUT, up: true, right: true });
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

describe('KeyboardInput key gate', () => {
  it('ignores the auto-repeat of a key that was already down before listening began', () => {
    const input = new KeyboardInput();
    input.handleKey('KeyJ', true, true);
    expect([...input.read()]).toEqual([]);
    input.handleKey('KeyJ', true, true);
    expect(input.isHeld('KeyJ')).toBe(false);
  });

  it('acts again on a fresh press after the key was let go', () => {
    const input = new KeyboardInput();
    input.handleKey('KeyJ', true, true);
    input.handleKey('KeyJ', false, false);
    input.handleKey('KeyJ', true, false);
    expect([...input.read()]).toEqual(['KeyJ']);
  });

  it('keeps a genuinely held key held through its own repeats', () => {
    const input = new KeyboardInput();
    input.handleKey('KeyD', true, false);
    input.handleKey('KeyD', true, true);
    expect(input.isHeld('KeyD')).toBe(true);
  });

  it('does not let repeats bring a key back after release-all', () => {
    const input = new KeyboardInput();
    input.handleKey('KeyD', true, false);
    input.releaseAll();
    input.handleKey('KeyD', true, true);
    expect(input.isHeld('KeyD')).toBe(false);
  });
});

describe('KeyboardInput suspended', () => {
  it('records nothing while suspended, from the keyboard or an on-screen key', () => {
    const input = new KeyboardInput();
    input.handleKey('KeyD', true, false);
    input.setSuspended(true);
    expect([...input.read()]).toEqual([]);
    input.handleKey('KeyW', true, false);
    input.handleKey('Space', true, false);
    input.pressVirtual('KeyJ');
    expect([...input.read()]).toEqual([]);
    expect(input.isHeld('KeyW')).toBe(false);
    expect(input.isHeld('KeyJ')).toBe(false);
  });

  it('forgets what happened during the pause when lifted, and a still-held key must be lifted first', () => {
    const input = new KeyboardInput();
    input.setSuspended(true);
    input.handleKey('Enter', true, false);
    input.handleKey('KeyW', true, false);
    input.setSuspended(false);
    expect([...input.read()]).toEqual([]);
    input.handleKey('Enter', true, true);
    expect(input.isHeld('Enter')).toBe(false);
    input.handleKey('Enter', false, false);
    input.handleKey('Enter', true, false);
    expect(input.isHeld('Enter')).toBe(true);
  });
});

describe('KeyboardInput.handleEvent', () => {
  const base = { code: 'KeyA', isDown: true, repeat: false, ctrlKey: false, metaKey: false };

  it('claims game keys so the page does not scroll or type', () => {
    expect(new KeyboardInput().handleEvent({ ...base, onButton: false })).toBe(true);
  });

  it('leaves a game key alone on a focused button, and keys the game does not use', () => {
    const input = new KeyboardInput();
    expect(input.handleEvent({ ...base, onButton: true })).toBe(false);
    expect(input.handleEvent({ ...base, code: 'F5', onButton: false })).toBe(false);
  });

  it('leaves Ctrl and Meta shortcuts to the browser', () => {
    const input = new KeyboardInput();
    expect(input.handleEvent({ ...base, ctrlKey: true, onButton: false })).toBe(false);
    expect(input.handleEvent({ ...base, metaKey: true, onButton: false })).toBe(false);
  });

  it('forgets every held key when Meta is released, as the browser then stops sending key ups', () => {
    const input = new KeyboardInput();
    input.handleKey('KeyD', true, false);
    input.handleEvent({ ...base, code: 'MetaLeft', isDown: false, onButton: false });
    expect(input.isHeld('KeyD')).toBe(false);
    input.handleKey('KeyD', true, false);
    input.handleEvent({ ...base, code: 'MetaRight', isDown: false, onButton: false });
    expect(input.isHeld('KeyD')).toBe(false);
  });
});

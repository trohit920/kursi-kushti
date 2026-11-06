import { describe, expect, it } from 'vitest';
import type { InputFrame } from '../../src/core/types';
import { framesFromHeld, KEY_LAYOUTS, KeyboardInput } from '../../src/input/keyboard';
import { screenKeyLayout } from '../../src/ui/screenKeys';

const ACTIONS: ReadonlyArray<keyof InputFrame> = [
  'left',
  'right',
  'jump',
  'punch',
  'kick',
  'special',
  'super',
  'parry',
];

/** Reads one input frame for player 1 from the keyboard, as the game does each step. */
function readFrame(keyboard: KeyboardInput): InputFrame {
  return framesFromHeld(keyboard.read(), KEY_LAYOUTS[0]);
}

describe('screenKeyLayout', () => {
  const keys = screenKeyLayout(KEY_LAYOUTS[0]);

  it('covers each action exactly once, in display order', () => {
    expect(keys.map((key) => key.action)).toEqual(ACTIONS);
  });

  it.each(ACTIONS)('uses the first player 1 code for %s', (action) => {
    const key = keys.find((candidate) => candidate.action === action);
    expect(key?.code).toBe(KEY_LAYOUTS[0][action][0]);
  });

  it('labels keys with letters and the action name', () => {
    expect(keys.map((key) => [key.label, key.caption])).toEqual([
      ['A', 'Left'],
      ['D', 'Right'],
      ['W', 'Jump'],
      ['J', 'Punch'],
      ['K', 'Kick'],
      ['L', 'Special'],
      ['I', 'Super'],
      ['Shift', 'Parry'],
    ]);
  });
});

describe('virtual keys on KeyboardInput', () => {
  it('a virtual press shows as the action while held', () => {
    const keyboard = new KeyboardInput();
    keyboard.pressVirtual('KeyJ');
    expect(readFrame(keyboard).punch).toBe(true);
    expect(readFrame(keyboard).punch).toBe(true);
    keyboard.releaseVirtual('KeyJ');
    expect(readFrame(keyboard).punch).toBe(false);
  });

  it('a tap released before a read is seen for exactly one read', () => {
    const keyboard = new KeyboardInput();
    keyboard.pressVirtual('KeyK');
    keyboard.releaseVirtual('KeyK');
    expect(readFrame(keyboard).kick).toBe(true);
    expect(readFrame(keyboard).kick).toBe(false);
  });

  it('keeps the key held until both a physical and a virtual press are released', () => {
    const keyboard = new KeyboardInput();
    keyboard.handleKey('KeyD', true);
    keyboard.pressVirtual('KeyD');
    keyboard.releaseVirtual('KeyD');
    expect(keyboard.isHeld('KeyD')).toBe(true);
    keyboard.pressVirtual('KeyD');
    keyboard.handleKey('KeyD', false);
    expect(keyboard.isHeld('KeyD')).toBe(true);
    keyboard.releaseVirtual('KeyD');
    expect(keyboard.isHeld('KeyD')).toBe(false);
  });

  it('releaseAll clears virtual keys and pending taps', () => {
    const keyboard = new KeyboardInput();
    keyboard.pressVirtual('KeyA');
    keyboard.pressVirtual('KeyL');
    keyboard.releaseAll();
    expect(keyboard.isHeld('KeyA')).toBe(false);
    expect(readFrame(keyboard)).toEqual(framesFromHeld(new Set(), KEY_LAYOUTS[0]));
  });
});

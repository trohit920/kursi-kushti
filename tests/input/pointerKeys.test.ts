import { describe, expect, it } from 'vitest';
import { KEY_LAYOUTS } from '../../src/input/keyboard';
import { PointerKeys } from '../../src/input/pointerKeys';
import { NO_STICK, stickKeyChanges } from '../../src/input/touch';

describe('PointerKeys', () => {
  it('holds a key from its first pointer to its last', () => {
    const keys = new PointerKeys();
    expect(keys.press(1, 'KeyJ')).toBe(true);
    expect(keys.press(2, 'KeyJ')).toBe(false);
    expect(keys.release(1)).toBeNull();
    expect(keys.release(2)).toBe('KeyJ');
  });

  it('ignores a pointer that already holds a key, and one it never saw', () => {
    const keys = new PointerKeys();
    keys.press(1, 'KeyJ');
    expect(keys.press(1, 'KeyK')).toBe(false);
    expect(keys.release(9)).toBeNull();
    expect(keys.release(1)).toBe('KeyJ');
    expect(keys.release(1)).toBeNull();
  });

  it('keeps six fingers apart', () => {
    const codes = ['KeyJ', 'KeyK', 'Space', 'Comma', 'Period', 'Enter'];
    const keys = new PointerKeys();
    codes.forEach((code, id) => {
      expect(keys.press(id, code)).toBe(true);
    });
    expect(keys.pointerIds()).toHaveLength(6);
    codes.forEach((code, id) => {
      expect(keys.release(id)).toBe(code);
    });
    expect(keys.pointerIds()).toEqual([]);
  });

  it('lets one player let go without touching the other, as each has its own', () => {
    const first = new PointerKeys();
    const second = new PointerKeys();
    first.press(1, KEY_LAYOUTS[0].punch[0] ?? '');
    second.press(2, KEY_LAYOUTS[1].punch[0] ?? '');
    expect(first.release(2)).toBeNull();
    expect(second.release(1)).toBeNull();
    expect(second.pointerIds()).toEqual([2]);
    expect(first.pointerIds()).toEqual([1]);
  });
});

describe('the two players keys', () => {
  it('share no code, so a press can only ever act for its owner', () => {
    const codes = (index: 0 | 1): string[] => Object.values(KEY_LAYOUTS[index]).flat();
    const second = new Set(codes(1));
    expect(codes(0).filter((code) => second.has(code))).toEqual([]);
  });
});

describe('stickKeyChanges', () => {
  it('uses the layout of the player who owns the stick', () => {
    const next = { ...NO_STICK, right: true, up: true };
    expect(stickKeyChanges(NO_STICK, next, KEY_LAYOUTS[0])).toEqual([
      { code: 'KeyD', down: true },
      { code: 'KeyW', down: true },
    ]);
    expect(stickKeyChanges(NO_STICK, next, KEY_LAYOUTS[1])).toEqual([
      { code: 'ArrowRight', down: true },
      { code: 'ArrowUp', down: true },
    ]);
  });

  it('lets go of what is no longer pushed, and says nothing for what stayed', () => {
    const held = { ...NO_STICK, left: true, down: true };
    const next = { ...NO_STICK, left: true };
    expect(stickKeyChanges(held, next, KEY_LAYOUTS[1])).toEqual([
      { code: 'ArrowDown', down: false },
    ]);
  });
});

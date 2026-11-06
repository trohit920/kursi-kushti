import { describe, expect, it } from 'vitest';
import { shouldDeliverKey } from '../../src/ui/keyRepeat';

describe('shouldDeliverKey', () => {
  it.each(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'])(
    'lets a held %s keep moving focus',
    (code) => {
      expect(shouldDeliverKey(code, true)).toBe(true);
    },
  );

  it.each(['Escape', 'Enter', 'Space', 'KeyJ', 'KeyE', 'Backspace', 'Comma', 'Tab'])(
    'drops the repeats of %s',
    (code) => {
      expect(shouldDeliverKey(code, true)).toBe(false);
    },
  );

  it.each(['Escape', 'Enter', 'KeyJ', 'ArrowUp'])('always delivers a first press of %s', (code) => {
    expect(shouldDeliverKey(code, false)).toBe(true);
  });
});

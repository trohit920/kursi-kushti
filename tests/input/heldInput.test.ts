import { describe, expect, it } from 'vitest';
import { HeldInputs } from '../../src/input/heldInput';

describe('HeldInputs', () => {
  it('starts with nothing held', () => {
    expect(new HeldInputs().anyHeld()).toBe(false);
  });

  it('counts a pointer until it comes up', () => {
    const held = new HeldInputs();
    held.pointerDown(3);
    expect(held.anyHeld()).toBe(true);
    held.pointerUp(3);
    expect(held.anyHeld()).toBe(false);
  });

  it('counts a game key until it comes up, and two fingers separately', () => {
    const held = new HeldInputs();
    held.keyDown('KeyJ');
    held.pointerDown(1);
    held.keyUp('KeyJ');
    expect(held.anyHeld()).toBe(true);
    held.pointerUp(1);
    expect(held.anyHeld()).toBe(false);
  });

  it('forgets everything when the page loses focus, as the ups will never come', () => {
    const held = new HeldInputs();
    held.keyDown('KeyJ');
    held.pointerDown(1);
    held.clear();
    expect(held.anyHeld()).toBe(false);
  });

  it('ignores an up it never saw go down', () => {
    const held = new HeldInputs();
    held.pointerUp(9);
    held.keyUp('KeyJ');
    expect(held.anyHeld()).toBe(false);
  });
});

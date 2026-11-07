import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { safeFrameFor } from '../../src/render/cameraFraming';
import { JOYSTICK_CSS, joystickSizePx } from '../../src/render/controlSizes';

const STYLES = readFileSync('src/ui/styles.css', 'utf8');
const PHONE: readonly [number, number] = [844, 390];
const SMALL_PHONE: readonly [number, number] = [667, 375];
const DESK: readonly [number, number] = [1280, 720];

describe('the joystick size', () => {
  it('matches the clamp in styles.css, which is what really sizes it', () => {
    expect(STYLES).toContain(`--joystick-size: ${JOYSTICK_CSS};`);
  });

  it.each([PHONE, SMALL_PHONE, DESK])('stays between its limits at %i by %i', (width, height) => {
    const size = joystickSizePx(width, height);
    expect(size).toBeGreaterThanOrEqual(112);
    expect(size).toBeLessThanOrEqual(168);
  });

  it('follows the tighter of the width and height shares', () => {
    expect(joystickSizePx(...PHONE)).toBeCloseTo(156, 5);
    expect(joystickSizePx(...SMALL_PHONE)).toBeCloseTo(146.74, 2);
  });
});

describe('the dvh variants of the control sizes', () => {
  it('sit in styles.css, so a toolbar cannot make them disagree with the camera', () => {
    expect(STYLES).toContain(`--joystick-size: ${JOYSTICK_CSS.replace('vh', 'dvh')};`);
    expect(STYLES).toContain('@supports (height: 1dvh)');
  });
});

describe('safeFrameFor in portrait', () => {
  const SIZES: ReadonlyArray<readonly [number, number]> = [
    [320, 568],
    [390, 664],
    [412, 839],
    [430, 932],
  ];

  it.each(SIZES)('keeps fighters above the whole stack of keys at %i by %i', (width, height) => {
    const key = Math.max(48, Math.min(64, Math.min(0.065 * width, 0.11 * height)));
    const stack = 3 * key + Math.max(44, 0.8 * key);
    expect(safeFrameFor(width, height, true, true).bottom * height).toBeGreaterThan(stack);
  });

  it('adds the home bar, which pushes the keys up', () => {
    const plain = safeFrameFor(390, 664, true, true);
    const inset = safeFrameFor(390, 664, true, true, { top: 0, right: 0, bottom: 34, left: 0 });
    expect(inset.bottom * 664).toBeGreaterThan(plain.bottom * 664 + 10);
  });

  it('adds a notch on top, which pushes the HUD down', () => {
    const plain = safeFrameFor(390, 664, true, true);
    const inset = safeFrameFor(390, 664, true, true, { top: 47, right: 0, bottom: 0, left: 0 });
    expect(inset.top * 664).toBeCloseTo(plain.top * 664 + 47, 5);
  });
});

describe('safeFrameFor with a notch to the side', () => {
  it('adds the insets to the cleared sides', () => {
    const plain = safeFrameFor(...PHONE, true, true);
    const inset = safeFrameFor(...PHONE, true, true, { top: 0, right: 47, bottom: 21, left: 47 });
    expect(inset.left * PHONE[0]).toBeCloseTo(plain.left * PHONE[0] + 47, 5);
    expect(inset.right * PHONE[0]).toBeCloseTo(plain.right * PHONE[0] + 47, 5);
  });
});

describe('safeFrameFor on touch', () => {
  it.each([PHONE, SMALL_PHONE, DESK])(
    'keeps fighters clear of the joystick on the left at %i by %i',
    (width, height) => {
      const touch = safeFrameFor(width, height, true, true);
      expect(touch.left * width).toBeGreaterThanOrEqual(joystickSizePx(width, height));
    },
  );

  it('leaves the right side as the face buttons need it', () => {
    const touch = safeFrameFor(...PHONE, true, true);
    const mouse = safeFrameFor(...PHONE, true, false);
    expect(touch.right).toBe(mouse.right);
  });

  it('is the same as before without touch', () => {
    const frame = safeFrameFor(...PHONE, true);
    expect(safeFrameFor(...PHONE, true, false)).toEqual(frame);
  });
});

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

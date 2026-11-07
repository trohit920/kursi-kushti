import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DUO_KEY_CSS,
  DUO_STICK_CSS,
  duoClusterPx,
  duoEdgePadPx,
  MIN_TOUCH_KEY_PX,
} from '../../src/render/controlSizes';
import { safeFrameForDuo } from '../../src/render/duoFraming';

const STYLES = readFileSync('src/ui/styles.css', 'utf8');
const DUO_CSS = readFileSync('src/ui/duoKeys.css', 'utf8');
const SIZES: ReadonlyArray<readonly [number, number]> = [
  [844, 390],
  [667, 300],
  [568, 232],
  [390, 664],
  [320, 568],
  [1024, 768],
  [768, 1024],
  [980, 450],
];

describe('the two player controls', () => {
  it.each(SIZES)('keep every button a finger wide at %i by %i', (width, height) => {
    expect(duoClusterPx(width, height).key).toBeGreaterThanOrEqual(MIN_TOUCH_KEY_PX);
  });

  it.each(SIZES)('fit both players side by side at %i by %i', (width, height) => {
    const cluster = duoClusterPx(width, height);
    expect(2 * cluster.width + 2 * duoEdgePadPx()).toBeLessThanOrEqual(width);
  });

  it.each(SIZES)('leave at least half the height at %i by %i', (width, height) => {
    expect(duoClusterPx(width, height).height + duoEdgePadPx()).toBeLessThanOrEqual(height / 2);
  });

  it('put the stick beside the buttons on a wide screen and above them on a tall one', () => {
    const wide = duoClusterPx(844, 390);
    expect(wide.width).toBeGreaterThan(wide.stick + wide.key);
    const tall = duoClusterPx(390, 664);
    expect(tall.height).toBeGreaterThan(tall.stick + tall.key);
    expect(tall.width).toBeLessThan(195);
  });

  it('are sized by the same numbers the page uses', () => {
    expect(STYLES).toContain(`--duo-key: ${DUO_KEY_CSS};`);
    expect(STYLES).toContain(`--duo-stick: ${DUO_STICK_CSS};`);
    expect(STYLES).toContain(`--duo-key: ${DUO_KEY_CSS.replace('vh', 'dvh')};`);
    expect(STYLES).toContain(`--duo-stick: ${DUO_STICK_CSS.replace('vh', 'dvh')};`);
  });

  it('show only on touch, tinted per player, and mirrored for the second', () => {
    expect(DUO_CSS).toContain('body.touch-ui #screen-keys.duo');
    expect(DUO_CSS).toMatch(/\.player-0\s*\{[^}]*--teal/);
    expect(DUO_CSS).toMatch(/\.player-1\s*\{[^}]*--magenta/);
    expect(DUO_CSS).toMatch(/\.player-1[^{]*\{[^}]*row-reverse/);
    expect(DUO_CSS).toContain('direction: rtl');
  });
});

describe('safeFrameForDuo', () => {
  it.each(SIZES)('keeps fighters above the controls at %i by %i', (width, height) => {
    const safe = safeFrameForDuo(width, height);
    expect(safe.bottom * height).toBeGreaterThanOrEqual(duoClusterPx(width, height).height);
  });

  it.each(SIZES)('leaves a band to fight in at %i by %i', (width, height) => {
    const safe = safeFrameForDuo(width, height);
    expect(safe.top + safe.bottom).toBeLessThan(0.9);
  });

  it('adds the home bar and the notch', () => {
    const plain = safeFrameForDuo(844, 390);
    const inset = safeFrameForDuo(844, 390, { top: 0, right: 47, bottom: 21, left: 47 });
    expect(inset.bottom).toBeGreaterThan(plain.bottom);
    expect(inset.left).toBeGreaterThan(plain.left);
  });
});

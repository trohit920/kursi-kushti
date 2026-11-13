// Pure helpers behind the scenes: music ducking under speech and the zoom crop clamp.
import {segmentStarts, VERTICAL_SEGMENTS, verticalFrames} from '../src/Vertical.tsx';
import {describe, expect, it} from 'vitest';
import {framePath, placeImage} from '../src/scenes/FrameClip.tsx';
import {musicVolume, speechWindows} from '../src/scenes/Soundtrack.tsx';

describe('musicVolume', () => {
  const windows = [{from: 100, to: 160}];

  it('is full away from speech and at least 8 dB down inside it', () => {
    const full = musicVolume(10, windows);
    const ducked = musicVolume(130, windows);
    expect(full).toBeCloseTo(1, 6);
    expect(20 * Math.log10(full / ducked)).toBeGreaterThanOrEqual(8);
  });

  it('ramps rather than jumps at the edges', () => {
    const edge = musicVolume(97, windows);
    expect(edge).toBeLessThan(1);
    expect(edge).toBeGreaterThan(musicVolume(130, windows));
  });

  it('has one speech window per spoken shot in each language', () => {
    expect(speechWindows('en')).toHaveLength(12);
    expect(speechWindows('hi')).toHaveLength(12);
  });
});

describe('placeImage', () => {
  const box = {width: 1920, height: 1080};

  it('centres the focus point when there is room', () => {
    const placed = placeImage({cx: 0.5, cy: 0.5, zoom: 2}, box, 16 / 9);
    expect(placed).toEqual({left: -960, top: -540, width: 3840, height: 2160});
  });

  it('keeps the box covered at the image edges', () => {
    const placed = placeImage({cx: 0, cy: 1, zoom: 2}, box, 16 / 9);
    expect(placed.left).toBe(0);
    expect(placed.top).toBe(1080 - 2160);
  });

  it('covers a tall column without stretching', () => {
    const placed = placeImage({cx: 0.4, cy: 0.3, zoom: 1}, {width: 320, height: 1080}, 16 / 9);
    expect(placed.height).toBe(1080);
    expect(placed.width).toBeCloseTo(1920, 6);
    expect(placed.left).toBeCloseTo(160 - 0.4 * 1920, 6);
  });
});

describe('framePath', () => {
  it('is 1-based, padded and clamped to the capture', () => {
    expect(framePath('fight-tlc', 0, 10)).toBe('frames/fight-tlc/0001.jpg');
    expect(framePath('fight-tlc', 25.7, 10)).toBe('frames/fight-tlc/0010.jpg');
  });
});

describe('vertical cut', () => {
  it('keeps whole shots and runs about 44 seconds', () => {
    expect(verticalFrames()).toBe(1320);
    expect(segmentStarts()).toEqual([0, 90, 450, 810, 1170]);
  });

  it('ends on the final card, including its early-starting line', () => {
    const last = VERTICAL_SEGMENTS[VERTICAL_SEGMENTS.length - 1];
    expect(last).toEqual({from: 2550, to: 2700});
  });
});

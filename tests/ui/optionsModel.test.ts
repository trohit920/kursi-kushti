import { describe, expect, it } from 'vitest';
import { KEY_LAYOUTS } from '../../src/input/keyboard';
import {
  clampVolume,
  controlsSections,
  stepVolume,
  VOLUME_STEP,
  withVolume,
} from '../../src/ui/optionsModel';

describe('clampVolume', () => {
  it.each([
    [Number.NaN, 0],
    [-1, 0],
    [-250.5, 0],
    [101, 100],
    [1e9, 100],
    [Number.POSITIVE_INFINITY, 100],
    [Number.NEGATIVE_INFINITY, 0],
    [0, 0],
    [100, 100],
    [42, 42],
    [42.4, 42],
    [42.5, 43],
    [99.6, 100],
  ])('turns %s into %s', (input, expected) => {
    expect(clampVolume(input)).toBe(expected);
  });
});

describe('stepVolume', () => {
  it('moves by whole steps and stays inside 0..100', () => {
    expect(stepVolume(50, 1)).toBe(50 + VOLUME_STEP);
    expect(stepVolume(50, -2)).toBe(50 - 2 * VOLUME_STEP);
    expect(stepVolume(98, 1)).toBe(100);
    expect(stepVolume(2, -1)).toBe(0);
  });
});

describe('withVolume', () => {
  it('changes one channel and leaves the others', () => {
    const options = { masterVolume: 100, musicVolume: 80, sfxVolume: 60 };
    expect(withVolume(options, 'musicVolume', 20)).toEqual({ ...options, musicVolume: 20 });
    expect(withVolume(options, 'sfxVolume', Number.NaN)).toEqual({ ...options, sfxVolume: 0 });
    expect(options.musicVolume).toBe(80);
  });
});

describe('controlsSections', () => {
  it('lists both layouts straight from KEY_LAYOUTS', () => {
    const sections = controlsSections(false);
    expect(sections.map((section) => section.title)).toEqual([
      'Player 1',
      'Player 2',
      'Gamepad',
      'Menus',
    ]);
    const first = sections[0]?.rows ?? [];
    expect(first.find((row) => row.action === 'Punch')?.keys).toBe('J');
    expect(first.find((row) => row.action === 'Move')?.keys).toBe('W / A / S / D');
  });

  it('lists the gamepad mapping the game really reads', () => {
    const pad = controlsSections(false).find((section) => section.title === 'Gamepad')?.rows ?? [];
    const keysOf = (action: string): string | undefined =>
      pad.find((row) => row.action === action)?.keys;
    expect(keysOf('Jump')).toBe('A');
    expect(keysOf('Punch')).toBe('X');
    expect(keysOf('Kick')).toBe('Y');
    expect(keysOf('Special')).toBe('B');
    expect(keysOf('Super')).toBe('RT');
    expect(keysOf('Parry')).toBe('LT / RB');
    expect(keysOf('Pause')).toBe('Start');
    expect(keysOf('Move')).toBe('Stick / d-pad');
  });

  it('follows a changed layout, so the reference cannot drift', () => {
    const changed = [{ ...KEY_LAYOUTS[0], jump: ['KeyZ'] }, KEY_LAYOUTS[1]] as const;
    const jump = controlsSections(false, changed)[0]?.rows.find((row) => row.action === 'Jump');
    expect(jump?.keys).toBe('Z');
  });

  it('adds the on-screen keys for a touch device, from the same layout', () => {
    const touch = controlsSections(true);
    expect(touch[0]?.title).toBe('On-screen keys');
    const punch = touch[0]?.rows.find((row) => row.action === 'Punch');
    expect(punch?.keys).toBe('J');
    expect(touch.map((section) => section.title)).toEqual(['On-screen keys', 'Gamepad', 'Menus']);
    expect(controlsSections(false).some((section) => section.title === 'On-screen keys')).toBe(
      false,
    );
  });
});

/**
 * The pure side of the Options screen: keeping a volume to whole numbers in 0..100, stepping it with
 * the keyboard, changing one channel of the saved options, and listing the controls. The controls
 * come from the real key layouts, so the reference cannot drift from what the keys do.
 */

import { MAX_VOLUME } from '../audio/sfxMap';
import type { Options } from '../core/progression';
import { KEY_LAYOUTS, type KeyLayout } from '../input/keyboard';
import { type ControlsRow, controlsRows, keyName } from './keyNames';

/** Which saved volume a slider changes. */
export type VolumeChannel = keyof Options;

/** The volume sliders, in the order shown. */
export const VOLUME_CHANNELS: ReadonlyArray<{ channel: VolumeChannel; label: string }> = [
  { channel: 'masterVolume', label: 'Master' },
  { channel: 'musicVolume', label: 'Music' },
  { channel: 'sfxVolume', label: 'Effects' },
];

/** The least a volume can be. */
export const MIN_VOLUME = 0;
/** How far one arrow press moves a slider. */
export const VOLUME_STEP = 5;

/** A titled list of controls. */
export interface ControlsSection {
  title: string;
  rows: ControlsRow[];
}

/** Shown for the four arrow keys together; keyName passes a name it does not know through as is. */
const ARROWS_NAME = 'arrows';

/** Codes of the keys every menu answers to, shown in the Menus section. */
const MENU_KEYS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['Move', ['KeyW', 'KeyS', ARROWS_NAME]],
  ['Choose', ['KeyJ', 'Enter', 'Space']],
  ['Back or pause', ['Escape']],
];
const MENU_KEY_SEPARATOR = ' / ';

/** The gamepad's standard mapping, as read by src/input/gamepad.ts, for the controls reference. */
const GAMEPAD_ROWS: readonly ControlsRow[] = [
  { action: 'Move', keys: 'Stick / d-pad' },
  { action: 'Jump', keys: 'A' },
  { action: 'Punch', keys: 'X' },
  { action: 'Kick', keys: 'Y' },
  { action: 'Special', keys: 'B' },
  { action: 'Super', keys: 'RT' },
  { action: 'Parry', keys: 'LT / RB' },
  { action: 'Pause', keys: 'Start' },
];

/** Keeps a volume a whole number from 0 to 100; anything that is not a number counts as silent. */
export function clampVolume(value: number): number {
  if (Number.isNaN(value)) return MIN_VOLUME;
  return Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, Math.round(value)));
}

/** Moves a volume by a number of slider steps, staying inside 0..100. */
export function stepVolume(value: number, steps: number): number {
  return clampVolume(value + steps * VOLUME_STEP);
}

/** Returns the options with one channel set, leaving the given object untouched. */
export function withVolume(options: Options, channel: VolumeChannel, value: number): Options {
  return { ...options, [channel]: clampVolume(value) };
}

/**
 * Everything the controls reference shows. A touch device gets its on-screen keys, the gamepad and the
 * menu keys: its own layout is the player 1 keys, and nobody shares a phone for hotseat, so those two
 * keyboard lists would only crowd the screen.
 */
export function controlsSections(
  touch: boolean,
  layouts: readonly [KeyLayout, KeyLayout] = KEY_LAYOUTS,
): ControlsSection[] {
  const gamepad: ControlsSection = { title: 'Gamepad', rows: [...GAMEPAD_ROWS] };
  const menus: ControlsSection = {
    title: 'Menus',
    rows: MENU_KEYS.map(([action, codes]) => ({
      action,
      keys: codes.map(keyName).join(MENU_KEY_SEPARATOR),
    })),
  };
  if (touch) return [{ title: 'On-screen keys', rows: controlsRows(layouts[0]) }, gamepad, menus];
  return [
    { title: 'Player 1', rows: controlsRows(layouts[0]) },
    { title: 'Player 2', rows: controlsRows(layouts[1]) },
    gamepad,
    menus,
  ];
}

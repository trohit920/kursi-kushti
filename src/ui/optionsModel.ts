/**
 * The pure side of the Options screen: keeping a volume to whole numbers in 0..100, stepping it with
 * the keyboard, changing one channel of the saved options, and listing the controls. The controls
 * come from the real key layouts, so the reference cannot drift from what the keys do.
 */

import { MAX_VOLUME } from '../audio/sfxMap';
import type { Options } from '../core/progression';
import { KEY_LAYOUTS, type KeyLayout } from '../input/keyboard';
import { type ControlsRow, controlsRows, keyName } from './keyNames';
import { screenKeyLayout } from './screenKeys';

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

/** Codes of the keys every menu answers to, shown in the Menus section. */
const MENU_KEYS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['Move', ['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS']],
  ['Choose', ['KeyJ', 'Enter', 'Space']],
  ['Back or pause', ['Escape']],
];
const MENU_KEY_SEPARATOR = ' / ';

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

/** The on-screen keys of a layout as rows: the action, then the key it presses. */
function touchRows(layout: KeyLayout): ControlsRow[] {
  return screenKeyLayout(layout).map((key) => ({ action: key.caption, keys: key.label }));
}

/** Everything the controls reference shows; touch devices get their on-screen keys first. */
export function controlsSections(
  touch: boolean,
  layouts: readonly [KeyLayout, KeyLayout] = KEY_LAYOUTS,
): ControlsSection[] {
  const sections: ControlsSection[] = [
    { title: 'Player 1', rows: controlsRows(layouts[0]) },
    { title: 'Player 2', rows: controlsRows(layouts[1]) },
    {
      title: 'Menus',
      rows: MENU_KEYS.map(([action, codes]) => ({
        action,
        keys: codes.map(keyName).join(MENU_KEY_SEPARATOR),
      })),
    },
  ];
  if (touch) sections.unshift({ title: 'On-screen keys', rows: touchRows(layouts[0]) });
  return sections;
}

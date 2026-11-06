/**
 * Readable names for keyboard codes and the rows of a controls list. Rows are derived from a real
 * KeyLayout, so what the pre-match screen says cannot drift from what the keys do.
 */

import type { InputFrame } from '../core/types';
import type { KeyLayout } from '../input/keyboard';

/** One line of a controls list. */
export interface ControlsRow {
  action: string;
  keys: string;
}

const KEY_CODE_PREFIX = 'Key';
const KEY_SEPARATOR = ' / ';
const HINT_SEPARATOR = '   ';

/** Names of the codes that are not simply KeyX. */
const SPECIAL_KEY_NAMES: Readonly<Record<string, string>> = {
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  ArrowLeft: 'Left arrow',
  ArrowRight: 'Right arrow',
  ArrowUp: 'Up arrow',
  ArrowDown: 'Down arrow',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  Escape: 'Esc',
  NumpadEnter: 'Numpad Enter',
};

/** Actions listed one per row, after the combined Move row. */
const SINGLE_ACTIONS: ReadonlyArray<readonly [string, keyof InputFrame]> = [
  ['Jump', 'jump'],
  ['Punch', 'punch'],
  ['Kick', 'kick'],
  ['Special', 'special'],
  ['Super', 'super'],
  ['Parry', 'parry'],
];

/** Readable name of a KeyboardEvent.code: KeyJ gives J, Comma gives a comma. */
export function keyName(code: string): string {
  const special = SPECIAL_KEY_NAMES[code];
  if (special !== undefined) return special;
  return code.startsWith(KEY_CODE_PREFIX) ? code.slice(KEY_CODE_PREFIX.length) : code;
}

/** Joins the names of several codes into one cell. */
function keysText(codes: readonly string[]): string {
  return codes.map(keyName).join(KEY_SEPARATOR);
}

/** One line of the in-match hint, such as "W / A / S / D move   Space jump", from a real layout. */
export function controlsHint(layout: KeyLayout): string {
  return controlsRows(layout)
    .map((row) => `${row.keys} ${row.action.toLowerCase()}`)
    .join(HINT_SEPARATOR);
}

/** Lists a layout as rows for the screen: Move first, then each other action. */
export function controlsRows(layout: KeyLayout): ControlsRow[] {
  return [
    {
      action: 'Move',
      keys: keysText([...layout.up, ...layout.left, ...layout.down, ...layout.right]),
    },
    ...SINGLE_ACTIONS.map(([action, button]) => ({ action, keys: keysText(layout[button]) })),
  ];
}

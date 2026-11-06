/**
 * Pure menu input from a gamepad: edges of the d-pad, left stick, A, B and Start become presses,
 * with key-style repeat on directions. State is kept every frame even while no menu shows, so a
 * button still held from the match is not an edge when a menu appears.
 */

import { PAD_BUTTON, type PadSnapshot } from './gamepad';

/** The controls a menu reads from a pad. */
export type MenuControl = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'start';

/** One press of a control; repeat is true for the auto-repeat of a held direction. */
export interface MenuPress {
  control: MenuControl;
  repeat: boolean;
}

/** Wait before a held direction starts to repeat, and the gap between repeats, in milliseconds. */
export const MENU_REPEAT_FIRST_MS = 380;
export const MENU_REPEAT_MS = 110;
/** Stick travel that moves a menu; firmer than in a match so a resting thumb never scrolls. */
export const MENU_STICK_THRESHOLD = 0.6;
/** Travel below which a held stick direction lets go; lower than the press so it does not flicker. */
export const MENU_STICK_RELEASE = 0.4;

const CONTROLS: readonly MenuControl[] = [
  'up',
  'down',
  'left',
  'right',
  'confirm',
  'back',
  'start',
];
const REPEATING: ReadonlySet<MenuControl> = new Set(['up', 'down', 'left', 'right']);
const AXIS_X = 0;
const AXIS_Y = 1;

/** What the menu reader remembers of one pad between frames. */
export interface MenuPadState {
  held: Record<MenuControl, boolean>;
  /** Controls that were down while no menu showed; they stay silent until released. */
  muted: Record<MenuControl, boolean>;
  /** When each held direction repeats next, in milliseconds. */
  nextRepeatMs: Record<MenuControl, number>;
}

/** A fresh state with nothing held. */
export function createMenuPadState(): MenuPadState {
  const held = {} as Record<MenuControl, boolean>;
  const muted = {} as Record<MenuControl, boolean>;
  const nextRepeatMs = {} as Record<MenuControl, number>;
  for (const control of CONTROLS) {
    held[control] = false;
    muted[control] = false;
    nextRepeatMs[control] = 0;
  }
  return { held, muted, nextRepeatMs };
}

/** Whether a stick direction is down: only the dominant axis counts, with hysteresis once held. */
function stickDown(control: MenuControl, x: number, y: number, wasDown: boolean): boolean {
  const limit = wasDown ? MENU_STICK_RELEASE : MENU_STICK_THRESHOLD;
  const horizontal = Math.abs(x) >= Math.abs(y);
  switch (control) {
    case 'up':
      return !horizontal && y < -limit;
    case 'down':
      return !horizontal && y > limit;
    case 'left':
      return horizontal && x < -limit;
    default:
      return horizontal && x > limit;
  }
}

/** Whether a control is down in a snapshot. */
function isDown(snapshot: PadSnapshot, control: MenuControl, wasDown: boolean): boolean {
  const button = (index: number): boolean => snapshot.buttons[index] === true;
  const x = snapshot.axes[AXIS_X] ?? 0;
  const y = snapshot.axes[AXIS_Y] ?? 0;
  switch (control) {
    case 'up':
      return button(PAD_BUTTON.dpadUp) || stickDown(control, x, y, wasDown);
    case 'down':
      return button(PAD_BUTTON.dpadDown) || stickDown(control, x, y, wasDown);
    case 'left':
      return button(PAD_BUTTON.dpadLeft) || stickDown(control, x, y, wasDown);
    case 'right':
      return button(PAD_BUTTON.dpadRight) || stickDown(control, x, y, wasDown);
    case 'confirm':
      return button(PAD_BUTTON.a);
    case 'back':
      return button(PAD_BUTTON.b);
    case 'start':
      return button(PAD_BUTTON.start);
  }
}

/**
 * Reads one frame of a pad and appends the presses to out. With emit false the state still follows
 * the pad but nothing is appended, which is how held buttons are carried over from a match.
 */
export function stepMenuPad(
  state: MenuPadState,
  snapshot: PadSnapshot,
  nowMs: number,
  emit: boolean,
  out: MenuPress[],
): void {
  for (const control of CONTROLS) {
    const wasDown = state.held[control];
    const down = isDown(snapshot, control, wasDown);
    state.held[control] = down;
    if (!down) {
      state.muted[control] = false;
      continue;
    }
    if (!emit) state.muted[control] = true;
    if (state.muted[control]) continue;
    if (!wasDown) {
      state.nextRepeatMs[control] = nowMs + MENU_REPEAT_FIRST_MS;
      if (emit) out.push({ control, repeat: false });
    } else if (REPEATING.has(control) && nowMs >= state.nextRepeatMs[control]) {
      state.nextRepeatMs[control] = nowMs + MENU_REPEAT_MS;
      if (emit) out.push({ control, repeat: true });
    }
  }
}

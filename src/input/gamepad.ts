/**
 * Pure gamepad maths. A PadSnapshot (axes and pressed flags) becomes an input frame through the
 * standard mapping, and a gate holds back controls that were already down when input was handed over
 * (a match starting, a resume, a pad plugged in) until they are let go of, so nothing acts by accident.
 */

import { type InputFrame, NO_INPUT } from '../core/types';

/** What the game reads from one pad: stick axes and whether each button is pressed. */
export interface PadSnapshot {
  axes: number[];
  buttons: boolean[];
}

/** Button indexes of the browser's standard gamepad mapping. */
export const PAD_BUTTON = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  leftBumper: 4,
  rightBumper: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  back: 8,
  start: 9,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
} as const;

/** Stick travel, 0 to 1, that must be passed before a direction counts. */
export const PAD_DEADZONE = 0.3;

const AXIS_X = 0;
const AXIS_Y = 1;
const BUTTONS = Object.keys(NO_INPUT) as ReadonlyArray<keyof InputFrame>;

/** True when button index is pressed; a button the pad lacks is released. */
function pressed(snapshot: PadSnapshot, index: number): boolean {
  return snapshot.buttons[index] === true;
}

/** Axis value, with a missing axis at rest. */
function axis(snapshot: PadSnapshot, index: number): number {
  return snapshot.axes[index] ?? 0;
}

/**
 * Turns a snapshot into an input frame: left stick or d-pad walks (up is a negative y), A jumps,
 * X punches, Y kicks, B is special, RT is super, and LT or RB parry. Writes into out when given.
 */
export function padToFrame(
  snapshot: PadSnapshot,
  deadzone: number = PAD_DEADZONE,
  out: InputFrame = { ...NO_INPUT },
): InputFrame {
  const x = axis(snapshot, AXIS_X);
  const y = axis(snapshot, AXIS_Y);
  out.left = x < -deadzone || pressed(snapshot, PAD_BUTTON.dpadLeft);
  out.right = x > deadzone || pressed(snapshot, PAD_BUTTON.dpadRight);
  out.up = y < -deadzone || pressed(snapshot, PAD_BUTTON.dpadUp);
  out.down = y > deadzone || pressed(snapshot, PAD_BUTTON.dpadDown);
  out.jump = pressed(snapshot, PAD_BUTTON.a);
  out.punch = pressed(snapshot, PAD_BUTTON.x);
  out.kick = pressed(snapshot, PAD_BUTTON.y);
  out.special = pressed(snapshot, PAD_BUTTON.b);
  out.super = pressed(snapshot, PAD_BUTTON.rightTrigger);
  out.parry =
    pressed(snapshot, PAD_BUTTON.leftTrigger) || pressed(snapshot, PAD_BUTTON.rightBumper);
  return out;
}

/** Whether the Start button is down. */
export function startPressed(snapshot: PadSnapshot): boolean {
  return pressed(snapshot, PAD_BUTTON.start);
}

/** Marks every control that is held in raw as blocked, so it must be released before it acts. */
export function blockHeld(raw: InputFrame, blocked: InputFrame): void {
  for (const button of BUTTONS) blocked[button] = raw[button];
}

/**
 * Writes raw into out with blocked controls held back. A blocked control that is no longer held
 * becomes free, so its next press goes through. Updates blocked in place.
 */
export function gateFrame(raw: InputFrame, blocked: InputFrame, out: InputFrame): InputFrame {
  for (const button of BUTTONS) {
    if (blocked[button] && raw[button]) {
      out[button] = false;
    } else {
      blocked[button] = false;
      out[button] = raw[button];
    }
  }
  return out;
}

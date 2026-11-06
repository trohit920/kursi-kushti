/**
 * Merges input frames from several devices into one. A player holding a button on any of their
 * devices holds it, so a keyboard, a touch screen and a gamepad can all drive the same fighter.
 */

import { type InputFrame, NO_INPUT } from '../core/types';

const BUTTONS = Object.keys(NO_INPUT) as ReadonlyArray<keyof InputFrame>;

/** Returns a new frame with every button held that is held in any of the given frames. */
export function mergeFrames(...frames: readonly InputFrame[]): InputFrame {
  const merged: InputFrame = { ...NO_INPUT };
  for (const frame of frames) {
    for (const button of BUTTONS) {
      if (frame[button]) merged[button] = true;
    }
  }
  return merged;
}

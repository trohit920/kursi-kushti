/**
 * Pure touch rules: when a device counts as touch, when the rotate prompt shows, and how a thumb
 * position on the joystick becomes the four direction keys, diagonals included.
 */

/** The four directions a joystick can hold. */
export interface StickDirs {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

/** A joystick at rest. */
export const NO_STICK: StickDirs = { left: false, right: false, up: false, down: false };

/** Push, as a share of the radius, that starts a direction, and the lower one that ends it. */
const PRESS_FRACTION = 0.3;
const RELEASE_FRACTION = 0.2;
/** Sine of 22.5 degrees: the push angle where a straight direction turns into a diagonal. */
const SECTOR_SIN = 0.383;
/** Slack on the sector edge once a direction is held, so a thumb on the edge does not flicker. */
const SECTOR_HYSTERESIS = 0.08;

/** True for a device whose main pointer is coarse or that has delivered a touch. */
export function isTouchEnvironment(coarsePointer: boolean, touchSeen: boolean): boolean {
  return coarsePointer || touchSeen;
}

/** True when a touch device is held upright, where the arena would be a thin strip. */
export function shouldShowRotatePrompt(width: number, height: number, isTouch: boolean): boolean {
  return isTouch && height > width;
}

/**
 * The directions held for a thumb offset (dx right, dy down, in pixels) from the joystick's centre.
 * Eight-way: a push is split into sectors of 45 degrees. Directions held before need a smaller push
 * and a slightly wider sector to stay held.
 */
export function stickDirections(
  previous: StickDirs,
  dx: number,
  dy: number,
  radius: number,
): StickDirs {
  const length = Math.hypot(dx, dy);
  const wasHeld = previous.left || previous.right || previous.up || previous.down;
  const threshold = (wasHeld ? RELEASE_FRACTION : PRESS_FRACTION) * radius;
  if (length <= threshold) return { ...NO_STICK };
  const nx = dx / length;
  const ny = dy / length;
  const edge = (was: boolean): number => (was ? SECTOR_SIN - SECTOR_HYSTERESIS : SECTOR_SIN);
  return {
    left: nx < -edge(previous.left),
    right: nx > edge(previous.right),
    up: ny < -edge(previous.up),
    down: ny > edge(previous.down),
  };
}

/**
 * Pure touch rules: when a device counts as touch, when the landscape hint is offered, and how a thumb
 * position on the joystick becomes the four direction keys, diagonals included.
 */

import type { KeyLayout } from './keyboard';

/** The directions in the order their keys change. */
const STICK_DIRECTIONS = ['left', 'right', 'up', 'down'] as const;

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

/** A key going down or coming up. */
export interface StickKeyChange {
  code: string;
  down: boolean;
}

/** The kinds of pointer a browser reports. */
export type PointerKind = 'mouse' | 'touch' | 'pen';

/**
 * What the page knows about how it is being used. The touch controls follow the last pointer kind
 * used, so a touchscreen laptop goes back to the D-pad when the mouse is picked up; the primary
 * pointer decides only until one has been used, and alone for the landscape hint. Each change method
 * returns true when something a listener could read has changed.
 */
export class TouchState {
  private coarse: boolean;
  private lastKind: PointerKind | null = null;

  constructor(coarsePrimary: boolean) {
    this.coarse = coarsePrimary;
  }

  /** True when touch controls should show now. */
  isTouch(): boolean {
    if (this.lastKind === null) return this.coarse;
    return this.lastKind === 'touch';
  }

  /** True when the device's main pointer is a finger, whatever was used last. */
  isCoarsePrimary(): boolean {
    return this.coarse;
  }

  /** Records the primary pointer kind. */
  setCoarse(coarsePrimary: boolean): boolean {
    const changed = this.coarse !== coarsePrimary;
    this.coarse = coarsePrimary;
    return changed;
  }

  /** Records a pointer going down. */
  pointer(kind: PointerKind): boolean {
    const before = this.isTouch();
    this.lastKind = kind;
    return before !== this.isTouch();
  }
}

/** True when a phone held upright may hear once that sideways is bigger; never during a match. */
export function shouldOfferLandscapeHint(
  size: { width: number; height: number },
  coarsePrimary: boolean,
  seen: boolean,
  matchRunning: boolean,
): boolean {
  return coarsePrimary && !seen && !matchRunning && size.height > size.width;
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

/** The keys that change between two stick positions, in the layout of the player who owns the stick. */
export function stickKeyChanges(
  held: StickDirs,
  next: StickDirs,
  layout: KeyLayout,
): StickKeyChange[] {
  const changes: StickKeyChange[] = [];
  for (const direction of STICK_DIRECTIONS) {
    const code = layout[direction][0];
    if (next[direction] !== held[direction] && code !== undefined) {
      changes.push({ code, down: next[direction] });
    }
  }
  return changes;
}

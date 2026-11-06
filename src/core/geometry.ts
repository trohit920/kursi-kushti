/**
 * Integer floor geometry: square roots, unit directions scaled by 1000, and the oriented box that
 * hits and zones test against a circular hurtbox. There is no trigonometry and no float state.
 *
 * Overflow bound: positions fit the 1600 by 900 arena, so offsets are at most 1600 and 900 and their
 * squares sum to under 3.4e6. Scaled by DIRECTION_SCALE squared that is under 3.4e12, and the largest
 * squared projection boxHitsCircle forms is under 2e13, all well inside the 2^53 of exact integers.
 */

/** Direction vectors have this length: 1000 means one whole unit. */
export const DIRECTION_SCALE = 1000;

/** Multiplying a squared distance by this before a square root gives the length in thousandths. */
export const DIRECTION_SCALE_SQUARED = DIRECTION_SCALE * DIRECTION_SCALE;

/** A unit direction on the floor, scaled by DIRECTION_SCALE. */
export interface Direction {
  x: number;
  z: number;
}

/** A rectangle on the floor: forward from `near` to `far` along a direction, `halfDepth` to each side. */
export interface FloorBox {
  originX: number;
  originZ: number;
  /** Direction the box points in, scaled by DIRECTION_SCALE. */
  dirX: number;
  dirZ: number;
  /** Start of the box along its direction, in world units; negative reaches behind the origin. */
  near: number;
  /** End of the box along its direction, in world units. */
  far: number;
  /** Half the box's size across its direction, in world units. */
  halfDepth: number;
}

const HALVING_DIVISOR = 2;

/** Divides and truncates toward zero, never returning a negative zero. */
export function truncDiv(dividend: number, divisor: number): number {
  return Math.trunc(dividend / divisor) + 0;
}

/** Largest integer whose square is at most n, by Newton's method; 0 for n of 0 or less. */
export function isqrt(n: number): number {
  if (n <= 0) return 0;
  let root = n;
  let next = Math.trunc((root + 1) / HALVING_DIVISOR);
  while (next < root) {
    root = next;
    next = Math.trunc((root + Math.trunc(n / root)) / HALVING_DIVISOR);
  }
  return root;
}

/**
 * Unit direction from one point to another, scaled by DIRECTION_SCALE and truncated toward zero, or
 * null when the points coincide. The length is taken in thousandths, so a very short diagonal keeps
 * its true angle. Components never exceed the scale, and reversing the points negates them exactly.
 */
export function direction(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): Direction | null {
  const offsetX = toX - fromX;
  const offsetZ = toZ - fromZ;
  if (offsetX === 0 && offsetZ === 0) return null;
  const scaledLength = isqrt((offsetX * offsetX + offsetZ * offsetZ) * DIRECTION_SCALE_SQUARED);
  return {
    x: truncDiv(offsetX * DIRECTION_SCALE_SQUARED, scaledLength),
    z: truncDiv(offsetZ * DIRECTION_SCALE_SQUARED, scaledLength),
  };
}

/**
 * True when a circle overlaps a floor box; merely touching does not count. Works in thousandths: the
 * centre is projected on the box's direction and across it, then the gap to the box on each axis is
 * compared with the radius by exact squares, so the corners are properly round.
 */
export function boxHitsCircle(
  box: FloorBox,
  centerX: number,
  centerZ: number,
  radius: number,
): boolean {
  const offsetX = centerX - box.originX;
  const offsetZ = centerZ - box.originZ;
  const along = offsetX * box.dirX + offsetZ * box.dirZ;
  const across = Math.abs(offsetX * box.dirZ - offsetZ * box.dirX);
  const gapAlong = Math.max(
    0,
    box.near * DIRECTION_SCALE - along,
    along - box.far * DIRECTION_SCALE,
  );
  const gapAcross = Math.max(0, across - box.halfDepth * DIRECTION_SCALE);
  const scaledRadius = radius * DIRECTION_SCALE;
  return gapAlong * gapAlong + gapAcross * gapAcross < scaledRadius * scaledRadius;
}

/**
 * Pure maths on a fighter model's vertex arrays: scaling it to a fighter's height with extra depth, its
 * bounds, and the middle of its depth near a point. A model made from one drawing is thin from the side,
 * so its depth is stretched; normals are corrected so the stretched surface still shades smoothly.
 */

/** Smallest and largest x, y and z over a set of positions. */
export interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

const AXES = 3;

/** Bounds of flat x, y, z positions. */
export function boundsOf(positions: Float32Array): Bounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += AXES) {
    for (let axis = 0; axis < AXES; axis += 1) {
      const value = positions[i + axis] ?? 0;
      min[axis] = Math.min(min[axis] ?? 0, value);
      max[axis] = Math.max(max[axis] ?? 0, value);
    }
  }
  return { min, max };
}

/**
 * Scales a model standing on y = 0 to a height, the same across, and its depth by an extra factor.
 * Normals follow the inverse transpose of the scale, so they lean as the stretched surface does.
 */
export function fitToHeight(
  positions: Float32Array,
  normals: Float32Array | null,
  height: number,
  depthScale: number,
): { positions: Float32Array; normals: Float32Array | null } {
  const { min, max } = boundsOf(positions);
  const modelHeight = (max[1] ?? 0) - (min[1] ?? 0);
  const scale = modelHeight > 0 ? height / modelHeight : 1;
  const scaled = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += AXES) {
    scaled[i] = (positions[i] ?? 0) * scale;
    scaled[i + 1] = ((positions[i + 1] ?? 0) - (min[1] ?? 0)) * scale;
    scaled[i + 2] = (positions[i + 2] ?? 0) * scale * depthScale;
  }
  if (normals === null) return { positions: scaled, normals: null };
  const turned = new Float32Array(normals.length);
  for (let i = 0; i < normals.length; i += AXES) {
    const x = normals[i] ?? 0;
    const y = normals[i + 1] ?? 0;
    const z = (normals[i + 2] ?? 0) / depthScale;
    const length = Math.hypot(x, y, z) || 1;
    turned[i] = x / length;
    turned[i + 1] = y / length;
    turned[i + 2] = z / length;
  }
  return { positions: scaled, normals: turned };
}

/**
 * The middle of the model's depth among vertices within a reach of a point seen from the front, or the
 * middle of the whole model's depth when no vertex is that close.
 */
export function depthCentreNear(
  positions: Float32Array,
  x: number,
  y: number,
  reach: number,
): number {
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < positions.length; i += AXES) {
    const dx = (positions[i] ?? 0) - x;
    const dy = (positions[i + 1] ?? 0) - y;
    if (dx * dx + dy * dy > reach * reach) continue;
    const z = positions[i + 2] ?? 0;
    low = Math.min(low, z);
    high = Math.max(high, z);
  }
  if (low > high) {
    const { min, max } = boundsOf(positions);
    return ((min[2] ?? 0) + (max[2] ?? 0)) / 2;
  }
  return (low + high) / 2;
}

/**
 * Least pelvis height for a model tipped by a body pitch: half its depth when lying flat, so a thick body
 * does not sink into the floor at a knockdown, and nothing when upright. A fixed half-depth floor lifted
 * deep models off the floor in the fighting stance, where the bent legs put the pelvis lower than that.
 */
export function lyingClearance(depth: number, bodyPitch: number): number {
  return depth * 0.5 * Math.abs(Math.sin(bodyPitch));
}

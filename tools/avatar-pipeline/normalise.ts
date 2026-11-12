/**
 * Pure maths that puts an image-to-3D fighter mesh into the game's frame: turned to face +Z, the flat
 * ground disc under its feet cut away, stood upright, feet on y = 0 and centred on x and z. It works on
 * plain typed arrays, so it runs in Node with no 3D library and is tested without any file.
 */

/** A triangle mesh as flat arrays: three floats a position or normal, two a texture coordinate. */
export interface MeshArrays {
  positions: Float32Array;
  normals: Float32Array | null;
  uvs: Float32Array | null;
  indices: Uint32Array;
}

/** A ground plane as y = slopeX * x + slopeZ * z + height. */
export interface GroundPlane {
  slopeX: number;
  slopeZ: number;
  height: number;
}

/** What normalising did, for the build log. */
export interface NormaliseReport {
  groundTrianglesRemoved: number;
  /** Turn about X and Z that stood the body upright, in radians. */
  leanX: number;
  leanZ: number;
  /** Size after normalising: width (x), height (y), depth (z), in the mesh's own units. */
  size: [number, number, number];
}

/** How the ground disc is found and cut. */
export interface NormaliseOptions {
  /** Whether to look for and cut a ground disc at all; a model made without one keeps its feet intact. */
  cutGround: boolean;
  /** Share of the height, from the lowest point, searched for the ground disc. */
  groundBand: number;
  /** A vertex whose normal's y is beyond this is flat enough to belong to the disc. */
  flatNormalY: number;
  /** Faces this close above the fitted disc, as a share of the height, are cut with it. */
  groundThickness: number;
  /** Fewest flat vertices that make a disc; with fewer, nothing is cut. */
  minGroundVertices: number;
  /** Bands of height, as shares, whose centres define the body's upright axis. */
  legBand: readonly [number, number];
  headBand: readonly [number, number];
}

/** Defaults measured on SF3D output: a thin disc in the lowest 8%, the legs at 8-16%, the head above 60%. */
export const DEFAULT_NORMALISE: NormaliseOptions = {
  cutGround: true,
  groundBand: 0.08,
  flatNormalY: 0.85,
  groundThickness: 0.02,
  minGroundVertices: 30,
  legBand: [0.08, 0.16],
  headBand: [0.6, 0.9],
};

const AXES = 3;
const UV_SIZE = 2;
const FIT_ROUNDS = 3;
const TRIM_FACTOR = 2;
const NO_INDEX = -1;

/** Raised when a mesh has no triangles left to work with. */
export class EmptyMeshError extends Error {
  constructor(stage: string) {
    super(`The mesh has no triangles ${stage}.`);
    this.name = 'EmptyMeshError';
  }
}

/** Lowest and highest value of one axis over every vertex. */
export function axisRange(positions: Float32Array, axis: number): [number, number] {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (let i = axis; i < positions.length; i += AXES) {
    const value = positions[i] ?? 0;
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return [low, high];
}

/** Turns a mesh half a turn about Y, so a model facing -Z faces +Z. */
export function turnAround(mesh: MeshArrays): MeshArrays {
  const flip = (source: Float32Array | null): Float32Array | null => {
    if (source === null) return null;
    const out = Float32Array.from(source);
    for (let i = 0; i < out.length; i += AXES) {
      out[i] = -(out[i] ?? 0);
      out[i + 2] = -(out[i + 2] ?? 0);
    }
    return out;
  };
  return { ...mesh, positions: flip(mesh.positions) as Float32Array, normals: flip(mesh.normals) };
}

/** Solves a 3x3 linear system by Cramer's rule; null when it is singular. */
function solve3(m: readonly number[], rhs: readonly number[]): [number, number, number] | null {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, k = 0] = m;
  const det = a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < Number.EPSILON) return null;
  const [r0 = 0, r1 = 0, r2 = 0] = rhs;
  const x = (r0 * (e * k - f * h) - b * (r1 * k - f * r2) + c * (r1 * h - e * r2)) / det;
  const y = (a * (r1 * k - f * r2) - r0 * (d * k - f * g) + c * (d * r2 - r1 * g)) / det;
  const z = (a * (e * r2 - r1 * h) - b * (d * r2 - r1 * g) + r0 * (d * h - e * g)) / det;
  return [x, y, z];
}

/** Least-squares plane y = sx * x + sz * z + h through points given as [x, y, z] triples. */
export function fitPlane(
  points: readonly (readonly [number, number, number])[],
): GroundPlane | null {
  let xx = 0;
  let xz = 0;
  let zz = 0;
  let sx = 0;
  let sz = 0;
  let xy = 0;
  let zy = 0;
  let sy = 0;
  for (const [x, y, z] of points) {
    xx += x * x;
    xz += x * z;
    zz += z * z;
    sx += x;
    sz += z;
    xy += x * y;
    zy += z * y;
    sy += y;
  }
  const solved = solve3([xx, xz, sx, xz, zz, sz, sx, sz, points.length], [xy, zy, sy]);
  if (solved === null) return null;
  return { slopeX: solved[0], slopeZ: solved[1], height: solved[2] };
}

/** How far a point lies above a plane, measured straight up. */
export function heightAbove(plane: GroundPlane, x: number, y: number, z: number): number {
  return y - (plane.slopeX * x + plane.slopeZ * z + plane.height);
}

/** Median of a list of numbers; zero for an empty list. */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((first, second) => first - second);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/** The flat, low vertices that may belong to the ground disc. */
function groundCandidates(mesh: MeshArrays, options: NormaliseOptions): [number, number, number][] {
  const { positions, normals } = mesh;
  const [low, high] = axisRange(positions, 1);
  const top = low + (high - low) * options.groundBand;
  const points: [number, number, number][] = [];
  for (let i = 0; i < positions.length; i += AXES) {
    const y = positions[i + 1] ?? 0;
    const normalY = normals === null ? 1 : Math.abs(normals[i + 1] ?? 0);
    if (y <= top && normalY >= options.flatNormalY) {
      points.push([positions[i] ?? 0, y, positions[i + 2] ?? 0]);
    }
  }
  return points;
}

/** Fits the ground disc, trimming points far off the plane (feet tops) before each refit. */
export function fitGround(mesh: MeshArrays, options: NormaliseOptions): GroundPlane | null {
  let points = groundCandidates(mesh, options);
  let plane: GroundPlane | null = null;
  for (let round = 0; round < FIT_ROUNDS; round += 1) {
    if (points.length < options.minGroundVertices) return plane;
    plane = fitPlane(points);
    if (plane === null) return null;
    const fitted = plane;
    const residuals = points.map(([x, y, z]) => Math.abs(heightAbove(fitted, x, y, z)));
    const limit = median(residuals) * TRIM_FACTOR;
    points = points.filter((_, i) => (residuals[i] ?? 0) <= limit);
  }
  return plane;
}

/** Drops every triangle lying wholly within a thickness above the plane, or below it. */
export function cutGround(
  mesh: MeshArrays,
  plane: GroundPlane,
  thickness: number,
): { mesh: MeshArrays; removed: number } {
  const { positions, indices } = mesh;
  const near = (vertex: number): boolean =>
    heightAbove(
      plane,
      positions[vertex * AXES] ?? 0,
      positions[vertex * AXES + 1] ?? 0,
      positions[vertex * AXES + 2] ?? 0,
    ) <= thickness;
  const kept: number[] = [];
  for (let i = 0; i < indices.length; i += AXES) {
    const a = indices[i] ?? 0;
    const b = indices[i + 1] ?? 0;
    const c = indices[i + 2] ?? 0;
    if (!(near(a) && near(b) && near(c))) kept.push(a, b, c);
  }
  const removed = (indices.length - kept.length) / AXES;
  return { mesh: { ...mesh, indices: Uint32Array.from(kept) }, removed };
}

/** Copies the listed items of a flat array with this many numbers per item. */
function gather(source: Float32Array, order: readonly number[], size: number): Float32Array {
  const out = new Float32Array(order.length * size);
  order.forEach((from, to) => {
    for (let k = 0; k < size; k += 1) out[to * size + k] = source[from * size + k] ?? 0;
  });
  return out;
}

/** Keeps only the vertices some triangle uses, renumbering the triangles. */
export function compact(mesh: MeshArrays): MeshArrays {
  const vertexCount = mesh.positions.length / AXES;
  const newIndex = new Int32Array(vertexCount).fill(NO_INDEX);
  const order: number[] = [];
  const indices = new Uint32Array(mesh.indices.length);
  mesh.indices.forEach((vertex, i) => {
    if (newIndex[vertex] === NO_INDEX) {
      newIndex[vertex] = order.length;
      order.push(vertex);
    }
    indices[i] = newIndex[vertex] ?? 0;
  });
  return {
    positions: gather(mesh.positions, order, AXES),
    normals: mesh.normals === null ? null : gather(mesh.normals, order, AXES),
    uvs: mesh.uvs === null ? null : gather(mesh.uvs, order, UV_SIZE),
    indices,
  };
}

/** Middle of the bounds of x, y and z over vertices in a band of height, given as shares. */
export function bandCentre(
  positions: Float32Array,
  band: readonly [number, number],
): { x: number; y: number; z: number } | null {
  const [low, high] = axisRange(positions, 1);
  const span = high - low;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += AXES) {
    const share = ((positions[i + 1] ?? 0) - low) / span;
    if (share < band[0] || share >= band[1]) continue;
    for (let axis = 0; axis < AXES; axis += 1) {
      const value = positions[i + axis] ?? 0;
      min[axis] = Math.min(min[axis] ?? 0, value);
      max[axis] = Math.max(max[axis] ?? 0, value);
    }
  }
  if (!Number.isFinite(min[0])) return null;
  const middle = (axis: number): number => ((min[axis] ?? 0) + (max[axis] ?? 0)) / 2;
  return { x: middle(0), y: middle(1), z: middle(2) };
}

/** Turns about X and Z that bring the head's centre straight above the legs' centre. */
export function uprightTurn(
  positions: Float32Array,
  options: NormaliseOptions,
): { aboutX: number; aboutZ: number } {
  const legs = bandCentre(positions, options.legBand);
  const head = bandCentre(positions, options.headBand);
  if (legs === null || head === null) return { aboutX: 0, aboutZ: 0 };
  const rise = head.y - legs.y;
  return {
    aboutX: -Math.atan2(head.z - legs.z, rise),
    aboutZ: Math.atan2(head.x - legs.x, rise),
  };
}

/** Rotates every position and normal about X, then about Z, through the origin. */
export function rotate(mesh: MeshArrays, aboutX: number, aboutZ: number): MeshArrays {
  const cosX = Math.cos(aboutX);
  const sinX = Math.sin(aboutX);
  const cosZ = Math.cos(aboutZ);
  const sinZ = Math.sin(aboutZ);
  const turn = (source: Float32Array | null): Float32Array | null => {
    if (source === null) return null;
    const out = new Float32Array(source.length);
    for (let i = 0; i < source.length; i += AXES) {
      const x = source[i] ?? 0;
      const y0 = source[i + 1] ?? 0;
      const z0 = source[i + 2] ?? 0;
      const y = y0 * cosX - z0 * sinX;
      out[i + 2] = y0 * sinX + z0 * cosX;
      out[i] = x * cosZ - y * sinZ;
      out[i + 1] = x * sinZ + y * cosZ;
    }
    return out;
  };
  return {
    ...mesh,
    positions: turn(mesh.positions) as Float32Array,
    normals: turn(mesh.normals),
  };
}

/** Share of the height, from the lowest point, whose vertices count as the feet when centring. */
export const FEET_BAND = 0.04;

/**
 * The x and z of the feet: the mean of the vertices in the lowest FEET_BAND of the height. The game
 * draws a fighter's floor ring under this point, so a deep model (long robe, big hair, depth boost)
 * centred on its bounds would stand off its ring; centring on the feet keeps them on it.
 */
export function feetCentre(positions: Float32Array): [number, number] {
  const [low, high] = axisRange(positions, 1);
  const top = low + (high - low) * FEET_BAND;
  let sumX = 0;
  let sumZ = 0;
  let count = 0;
  for (let i = 0; i < positions.length; i += AXES) {
    if ((positions[i + 1] ?? Number.POSITIVE_INFINITY) > top) continue;
    sumX += positions[i] ?? 0;
    sumZ += positions[i + 2] ?? 0;
    count += 1;
  }
  return count === 0 ? [0, 0] : [sumX / count, sumZ / count];
}

/** Moves a mesh so its lowest point is on y = 0 and its feet are centred on x and z. */
export function placeOnFloor(mesh: MeshArrays): MeshArrays {
  const [yLow] = axisRange(mesh.positions, 1);
  const [feetX, feetZ] = feetCentre(mesh.positions);
  const shift = [-feetX, -yLow, -feetZ];
  const positions = Float32Array.from(mesh.positions);
  for (let i = 0; i < positions.length; i += 1) {
    positions[i] = (positions[i] ?? 0) + (shift[i % AXES] ?? 0);
  }
  return { ...mesh, positions };
}

/** Width, height and depth of a mesh's bounds. */
function sizeOf(positions: Float32Array): [number, number, number] {
  const span = (axis: number): number => {
    const [low, high] = axisRange(positions, axis);
    return high - low;
  };
  return [span(0), span(1), span(2)];
}

/**
 * Per-fighter changes to the defaults. Maya Behen's long kameez ends in a flat hem low on the body, which
 * the disc search took for the ground, cutting away her legs and sandals; her model (made on a white
 * background) has no disc, so nothing is cut.
 */
const FIGHTER_OPTIONS: Readonly<Record<string, Partial<NormaliseOptions>>> = {
  maya: { cutGround: false },
};

/** The normalising options for a fighter: the defaults plus any override of its own. */
export function optionsFor(fighterId: string): NormaliseOptions {
  const own = Object.hasOwn(FIGHTER_OPTIONS, fighterId) ? FIGHTER_OPTIONS[fighterId] : undefined;
  return { ...DEFAULT_NORMALISE, ...own };
}

/** Runs every step: turn to +Z, cut the ground disc, stand upright, put the feet on the floor and centre them. */
export function normaliseAvatar(
  source: MeshArrays,
  options: NormaliseOptions = DEFAULT_NORMALISE,
): { mesh: MeshArrays; report: NormaliseReport } {
  if (source.indices.length === 0) throw new EmptyMeshError('to start with');
  let mesh = turnAround(source);
  const [low, high] = axisRange(mesh.positions, 1);
  const plane = options.cutGround ? fitGround(mesh, options) : null;
  let removed = 0;
  if (plane !== null) {
    const cut = cutGround(mesh, plane, (high - low) * options.groundThickness);
    mesh = cut.mesh;
    removed = cut.removed;
  }
  if (mesh.indices.length === 0) throw new EmptyMeshError('after cutting the ground');
  mesh = compact(mesh);
  const lean = uprightTurn(mesh.positions, options);
  mesh = placeOnFloor(rotate(mesh, lean.aboutX, lean.aboutZ));
  return {
    mesh,
    report: {
      groundTrianglesRemoved: removed,
      leanX: lean.aboutX,
      leanZ: lean.aboutZ,
      size: sizeOf(mesh.positions),
    },
  };
}

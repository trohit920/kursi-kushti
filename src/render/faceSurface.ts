/**
 * The pure shape of a sculpted head. Face data becomes a distance field: soft-blended ellipsoids for
 * skull, jaw, cheeks and brow, with sockets carved out and a nose joined on, plus hair and beard as a
 * thickness over that skin. Everything is in head radii, and meshes are built by asking this for points.
 */

import type { CurvePoint, FaceSculpt, HairShape } from '../core/faceTypes';

const HUNDREDTH = 0.01;
/** Softness of the blend between the masses of the face, in head radii. */
const BLEND = 0.15;
const SOCKET_BLEND = 0.09;
const NOSE_BLEND = 0.08;
/** Fixed depths of the face in head radii; the data moves the shapes across and up. */
const FACE_PLANE_Z = 0.8;
const BROW_Z = 0.74;
const BROW_DEPTH = 0.12;
const BROW_HALF_HEIGHT = 0.075;
const MUZZLE_Z = 0.58;
const MUZZLE_DEPTH = 0.3;
const MUZZLE_WIDTH_SHARE = 1.3;
const MUZZLE_HEIGHT = 0.24;
const SOCKET_WIDTH_SHARE = 1.5;
const SOCKET_HEIGHT_SHARE = 2.6;
const SOCKET_DEPTH = 0.12;
const CHIN_DEPTH_SHARE = 1.15;
const CHEEK_DEPTH_SHARE = 0.9;
const WING_DROP = 0.05;
const WING_DEPTH_SHARE = 1.1;
const BRIDGE_ROOT_SHARE = 0.85;
/** How far along a ray a march starts, and how fine it ends, in head radii. */
const MARCH_REACH = 2.1;
const MARCH_DONE = 0.0015;
const MARCH_LEAST_STEP = 0.0025;
const MARCH_SAFETY = 0.75;
const MARCH_LIMIT = 72;
/** Extra steps onto the surface after a march, so its small error does not show as ripples in the shading. */
const REFINE_STEPS = 2;
/** How far outside a neighbouring ray's answer a march starts, in head radii. */
const NEAR_MARGIN = 0.22;
/** No hair or beard stands further off the skin than this, in head radii. */
const THICKEST = 0.6;
/** Beyond this far from the skin, a march steps by distance alone and leaves hair and beard uncounted. */
const FAR_FROM_SKIN = 0.75;
const MIN_RADIUS = 0.05;

const HAIR_EDGE = 0.045;
const PART_WIDTH = 0.05;
const PART_MIN_RISE = 0.4;
const TOUSLE_RATE_X = 9;
const TOUSLE_RATE_Y = 5;
const TOUSLE_RATE_Z = 7;
const BEARD_EDGE = 0.035;
const BEARD_YAW_EDGE = 0.14;
const CHIN_TOP_Y = -0.72;
const CHIN_FULL_Y = -1.12;
const TUFT_DEPTH = 0.012;
const TUFT_RATE_X = 21;
const TUFT_RATE_Y = 9;
const HALF = 0.5;

/** An axis-aligned ellipsoid. */
interface Ellipsoid {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

/** Rough but smooth distance to an ellipsoid. */
function ellipsoidDistance(shape: Ellipsoid, x: number, y: number, z: number): number {
  const dx = x - shape.x;
  const dy = y - shape.y;
  const dz = z - shape.z;
  const inner = Math.hypot(dx / shape.rx, dy / shape.ry, dz / shape.rz);
  const outer = Math.hypot(
    dx / (shape.rx * shape.rx),
    dy / (shape.ry * shape.ry),
    dz / (shape.rz * shape.rz),
  );
  return outer === 0 ? -Math.min(shape.rx, shape.ry, shape.rz) : (inner * (inner - 1)) / outer;
}

/** Polynomial smooth minimum: joins two shapes with a fillet of about this size. */
function smoothMin(a: number, b: number, size: number): number {
  const share = Math.max(size - Math.abs(a - b), 0) / size;
  return Math.min(a, b) - share * share * size * HALF * HALF;
}

/** Smooth transition from 0 at one edge to 1 at the other; the edges may be in either order. */
export function smoothStep(from: number, to: number, value: number): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

/** Reads a curve of hundredths at a position, in plain units, flat beyond its ends. */
export function curveAt(points: readonly CurvePoint[], position: number): number {
  const at = position / HUNDREDTH;
  let previous = points[0];
  if (previous === undefined) return 0;
  if (at <= previous[0]) return previous[1] * HUNDREDTH;
  for (const point of points) {
    if (at <= point[0]) {
      const share = (at - previous[0]) / (point[0] - previous[0]);
      const eased = share * share * (3 - 2 * share);
      return (previous[1] + (point[1] - previous[1]) * eased) * HUNDREDTH;
    }
    previous = point;
  }
  return previous[1] * HUNDREDTH;
}

/** The masses that add up to the bare head, nose left out. */
function massesOf(face: FaceSculpt): Ellipsoid[] {
  const { skull, jaw, chin, cheek, brow, lips } = face;
  const h = HUNDREDTH;
  const browSpan = (brow.x + brow.length) * h;
  return [
    {
      x: 0,
      y: skull.rise * h,
      z: -skull.back * h,
      rx: skull.width * h,
      ry: skull.height * h,
      rz: skull.depth * h,
    },
    { x: 0, y: -jaw.drop * h, z: 0, rx: jaw.width * h, ry: jaw.height * h, rz: jaw.depth * h },
    {
      x: 0,
      y: -chin.drop * h,
      z: chin.forward * h,
      rx: chin.width * h,
      ry: chin.height * h,
      rz: chin.width * h * CHIN_DEPTH_SHARE,
    },
    {
      x: 0,
      y: lips.y * h,
      z: MUZZLE_Z,
      rx: lips.width * h * MUZZLE_WIDTH_SHARE,
      ry: MUZZLE_HEIGHT,
      rz: MUZZLE_DEPTH,
    },
    {
      x: 0,
      y: brow.y * h,
      z: BROW_Z - BROW_DEPTH + brow.ridge * h,
      rx: browSpan,
      ry: BROW_HALF_HEIGHT,
      rz: BROW_DEPTH * 2,
    },
    ...mirrored({
      x: cheek.x * h,
      y: cheek.y * h,
      z: cheek.forward * h,
      rx: cheek.size * h,
      ry: cheek.size * h,
      rz: cheek.size * h * CHEEK_DEPTH_SHARE,
    }),
  ];
}

/** An ellipsoid and its mirror image across the middle of the face. */
function mirrored(shape: Ellipsoid): [Ellipsoid, Ellipsoid] {
  return [shape, { ...shape, x: -shape.x }];
}

/** The eye sockets, carved out of the head. */
function socketsOf(face: FaceSculpt): Ellipsoid[] {
  const { eye } = face;
  const h = HUNDREDTH;
  return mirrored({
    x: eye.x * h,
    y: eye.y * h,
    z: FACE_PLANE_Z + (SOCKET_DEPTH - eye.socket * h),
    rx: eye.width * h * SOCKET_WIDTH_SHARE,
    ry: eye.open * h * SOCKET_HEIGHT_SHARE,
    rz: SOCKET_DEPTH,
  });
}

/** The tip and wings of the nose. */
function noseBallsOf(face: FaceSculpt): Ellipsoid[] {
  const { nose } = face;
  const h = HUNDREDTH;
  const tipZ = FACE_PLANE_Z + nose.length * h;
  return [
    {
      x: 0,
      y: nose.tipY * h,
      z: tipZ,
      rx: nose.tip * h,
      ry: nose.tip * h,
      rz: nose.tip * h,
    },
    ...mirrored({
      x: nose.wing * h,
      y: nose.tipY * h - WING_DROP,
      z: tipZ - (nose.length * h + nose.wingSize * h) * HALF,
      rx: nose.wingSize * h,
      ry: nose.wingSize * h,
      rz: nose.wingSize * h * WING_DEPTH_SHARE,
    }),
  ];
}

/** Distance to the bridge of a nose: a tapered round bar from its root down to its tip. */
function bridgeDistance(face: FaceSculpt, x: number, y: number, z: number): number {
  const { nose } = face;
  const h = HUNDREDTH;
  const rootY = nose.topY * h;
  const rootZ = FACE_PLANE_Z;
  const spanY = nose.tipY * h - rootY;
  const spanZ = nose.length * h;
  const along = ((y - rootY) * spanY + (z - rootZ) * spanZ) / (spanY * spanY + spanZ * spanZ);
  const share = Math.min(1, Math.max(0, along));
  const width = nose.bridge * h * BRIDGE_ROOT_SHARE + (nose.tip - nose.bridge) * h * share;
  return Math.hypot(x, y - rootY - spanY * share, z - rootZ - spanZ * share) - width;
}

/** Hair's thickness along a unit direction, before it is cut to the hairline. */
function hairLift(hair: HairShape, dx: number, dy: number, dz: number): number {
  const h = HUNDREDTH;
  let lift = hair.thick * h;
  for (const puff of hair.puffs) {
    const pitch = puff.pitch * h;
    const yaw = puff.yaw * h;
    const across = (dx - Math.sin(yaw) * Math.cos(pitch)) / (puff.spreadYaw * h);
    const upward = (dy - Math.sin(pitch)) / (puff.spreadPitch * h);
    const forward = (dz - Math.cos(yaw) * Math.cos(pitch)) / (puff.spreadPitch * h);
    lift += puff.lift * h * Math.exp(-(across * across + upward * upward + forward * forward));
  }
  if (hair.tousle > 0) {
    const lump = Math.sin(dx * TOUSLE_RATE_X) * Math.sin(dz * TOUSLE_RATE_Z + dy * TOUSLE_RATE_Y);
    lift += hair.tousle * h * lump;
  }
  if (hair.partDepth > 0 && dy > PART_MIN_RISE && dz > 0) {
    const off = (dx - hair.partX * h) / PART_WIDTH;
    lift -= hair.partDepth * h * Math.exp(-off * off);
  }
  return Math.max(0, lift);
}

/** A signed distance to a surface at a place. */
type DistanceField = (x: number, y: number, z: number) => number;

/** Everything a mesh needs to know about a head's shape. */
export interface FaceSurface {
  /** Distance to the bare skin, without the nose. */
  skinDistance(x: number, y: number, z: number): number;
  /** Distance to the bare skin with the nose joined on. */
  fullDistance(x: number, y: number, z: number): number;
  /** How far out the bare skin is along a direction from the centre; near is a neighbour's answer. */
  skinRadius(dx: number, dy: number, dz: number, near?: number): number;
  /** How far out the nosed skin is along a direction from the centre; near is a neighbour's answer. */
  fullRadius(dx: number, dy: number, dz: number, near?: number): number;
  /** Depth of the nosed skin seen straight from the front. */
  noseFrontZ(x: number, y: number): number;
  /** Depth of the outermost surface, hair and beard included, seen straight from the front. */
  outerFrontZ(x: number, y: number): number;
  /** How much of a point is under hair, from 0 to 1. */
  hairShare(x: number, y: number, z: number): number;
  /** How much of a point is under beard, from 0 to 1. */
  beardShare(x: number, y: number, z: number): number;
  /** How far hair and beard stand off the skin at a point. */
  thicknessAt(x: number, y: number, z: number): number;
  /** How far fully grown hair stands off the skin along a direction. */
  hairLift(x: number, y: number, z: number): number;
  /** How far a fully grown beard stands off the skin at a place on the face. */
  beardLift(x: number, y: number): number;
}

/** Walks a ray in from its far end until it meets a distance field; returns the distance from its start. */
function marchIn(
  field: (x: number, y: number, z: number) => number,
  origin: readonly [number, number, number],
  direction: readonly [number, number, number],
  reach: number,
): number {
  const [ox, oy, oz] = origin;
  const [dx, dy, dz] = direction;
  let along = reach;
  for (let step = 0; step < MARCH_LIMIT && along > MIN_RADIUS; step++) {
    const distance = field(ox + dx * along, oy + dy * along, oz + dz * along);
    if (distance < MARCH_DONE) break;
    along -= Math.max(distance * MARCH_SAFETY, MARCH_LEAST_STEP);
  }
  for (let step = 0; step < REFINE_STEPS; step++) {
    along -= field(ox + dx * along, oy + dy * along, oz + dz * along);
  }
  return Math.max(along, MIN_RADIUS);
}

/**
 * How far out a field is along a direction from the centre. Starting just outside a neighbour's answer
 * saves most of the walk; a start already inside the surface falls back to the long way in.
 */
function radiusAlong(
  field: DistanceField,
  dx: number,
  dy: number,
  dz: number,
  near?: number,
): number {
  const length = Math.hypot(dx, dy, dz);
  const direction = [dx / length, dy / length, dz / length] as const;
  if (near !== undefined) {
    const start = near + NEAR_MARGIN;
    const outside = field(direction[0] * start, direction[1] * start, direction[2] * start);
    if (outside > 0) return marchIn(field, [0, 0, 0], direction, start);
  }
  return marchIn(field, [0, 0, 0], direction, MARCH_REACH);
}

/** Walks straight back from in front of the face until it meets a distance field; returns the depth. */
function frontDepth(
  field: (x: number, y: number, z: number) => number,
  x: number,
  y: number,
): number {
  let z = MARCH_REACH;
  for (let step = 0; step < MARCH_LIMIT && z > 0; step++) {
    const distance = field(x, y, z);
    if (distance < MARCH_DONE) break;
    z -= Math.max(distance * MARCH_SAFETY, MARCH_LEAST_STEP);
  }
  for (let step = 0; step < REFINE_STEPS; step++) z -= field(x, y, z);
  return Math.max(z, 0);
}

/** How far a beard stands off the skin where it is fully grown. */
function beardLift(face: FaceSculpt, x: number, y: number): number {
  const { beard } = face;
  if (beard === null) return 0;
  const across = x / (beard.chinWidth * HUNDREDTH);
  const chin =
    beard.chinLength *
    HUNDREDTH *
    Math.exp(-across * across) *
    smoothStep(CHIN_TOP_Y, CHIN_FULL_Y, y);
  const tuft = TUFT_DEPTH * Math.sin(x * TUFT_RATE_X) * Math.cos(y * TUFT_RATE_Y);
  return beard.thick * HUNDREDTH + chin + tuft;
}

/** A face compiled into its distance field and the masks of its hair and beard. */
class CompiledFace implements FaceSurface {
  private readonly masses: readonly Ellipsoid[];
  private readonly sockets: readonly Ellipsoid[];
  private readonly noseBalls: readonly Ellipsoid[];
  private readonly toSkin = (x: number, y: number, z: number): number => this.skinDistance(x, y, z);
  private readonly toFull = (x: number, y: number, z: number): number => this.fullDistance(x, y, z);
  private readonly toOuter = (x: number, y: number, z: number): number => {
    const full = this.fullDistance(x, y, z);
    return full > FAR_FROM_SKIN ? full - THICKEST : full - this.thicknessAt(x, y, z);
  };

  constructor(private readonly face: FaceSculpt) {
    this.masses = massesOf(face);
    this.sockets = socketsOf(face);
    this.noseBalls = noseBallsOf(face);
  }

  skinDistance(x: number, y: number, z: number): number {
    let distance = Number.POSITIVE_INFINITY;
    for (const mass of this.masses) {
      distance = smoothMin(distance, ellipsoidDistance(mass, x, y, z), BLEND);
    }
    for (const socket of this.sockets) {
      distance = -smoothMin(-distance, ellipsoidDistance(socket, x, y, z), SOCKET_BLEND);
    }
    return distance;
  }

  fullDistance(x: number, y: number, z: number): number {
    let nose = bridgeDistance(this.face, x, y, z);
    for (const ball of this.noseBalls) {
      nose = smoothMin(nose, ellipsoidDistance(ball, x, y, z), NOSE_BLEND);
    }
    return smoothMin(this.skinDistance(x, y, z), nose, NOSE_BLEND);
  }

  skinRadius(dx: number, dy: number, dz: number, near?: number): number {
    return radiusAlong(this.toSkin, dx, dy, dz, near);
  }

  fullRadius(dx: number, dy: number, dz: number, near?: number): number {
    return radiusAlong(this.toFull, dx, dy, dz, near);
  }

  noseFrontZ(x: number, y: number): number {
    return frontDepth(this.toFull, x, y);
  }

  outerFrontZ(x: number, y: number): number {
    return frontDepth(this.toOuter, x, y);
  }

  hairShare(x: number, y: number, z: number): number {
    const { hair } = this.face;
    const line = curveAt(hair.hairline, Math.atan2(x, z));
    const pitch = Math.atan2(y, Math.hypot(x, z));
    const crown = hair.crown * HUNDREDTH;
    const belowCrown = 1 - smoothStep(crown - HAIR_EDGE, crown + HAIR_EDGE, pitch);
    return smoothStep(line - HAIR_EDGE, line + HAIR_EDGE, pitch) * belowCrown;
  }

  beardShare(x: number, y: number, z: number): number {
    const { beard } = this.face;
    if (beard === null) return 0;
    const top = curveAt(beard.edge, Math.abs(x));
    const below = 1 - smoothStep(top - BEARD_EDGE, top + BEARD_EDGE, y);
    if (below === 0) return 0;
    const yaw = Math.abs(Math.atan2(x, z));
    const limit = beard.backYaw * HUNDREDTH;
    return below * (1 - smoothStep(limit - BEARD_YAW_EDGE, limit, yaw));
  }

  hairLift(x: number, y: number, z: number): number {
    const length = Math.hypot(x, y, z) || 1;
    return hairLift(this.face.hair, x / length, y / length, z / length);
  }

  beardLift(x: number, y: number): number {
    return beardLift(this.face, x, y);
  }

  thicknessAt(x: number, y: number, z: number): number {
    const hair = this.hairShare(x, y, z);
    const lift = hair > 0 ? hair * this.hairLift(x, y, z) : 0;
    return lift + this.beardShare(x, y, z) * beardLift(this.face, x, y);
  }
}

/** Compiles face data into the shape a head's meshes are built from. */
export function createFaceSurface(face: FaceSculpt): FaceSurface {
  return new CompiledFace(face);
}

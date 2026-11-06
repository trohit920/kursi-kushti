/**
 * Pure maths of the match camera. It sits tilted over the floor at a fixed pitch with a small yaw,
 * and every point it must keep in view gives one straight-line limit on where the camera may be, so
 * the nearest pose that frames them all has an exact closed form. Nothing here touches Three.js.
 *
 * A pose is held in the camera's own axes: `side` along its right, `rise` along its up, and `back`
 * behind the origin along its view line. Each coordinate eases on its own, which keeps smoothing
 * frame-rate independent, and zoom is just `back`.
 */

import { ARENA_DEPTH, ARENA_WIDTH } from '../core/constants';
import type { Telegraph } from '../core/types';
import {
  CAMERA_FOV_DEGREES,
  lerp,
  smoothingFactor,
  WORLD_UNITS_PER_SCENE_UNIT,
  worldToSceneX,
  worldToSceneZ,
} from './viewMath';

/** Pitch of the camera below the horizontal, in degrees. */
export const CAMERA_TILT_DEGREES = 27;
/** Closest the camera comes, in scene units along its view line. */
export const CAMERA_MIN_BACK = 13;
/** Farthest the camera needs to go, for the narrowest supported portrait screen, in scene units. */
export const CAMERA_MAX_BACK = 90;
/** Largest yaw, in radians: small enough that W is always up the screen and D always right. */
export const CAMERA_MAX_YAW = 0.14;
/** Share of the gap to its target the camera closes per tick. */
export const CAMERA_RATE = 0.09;
/** The gentler follow used under reduced motion. */
export const CAMERA_REDUCED_RATE = 0.04;
/**
 * While a zone is live the camera closes on a framing that includes it this much faster, so it is in
 * view by the zone's first active tick (the shortest startup is well over 20 ticks).
 */
export const CAMERA_ZONE_RATE = 0.2;
export const CAMERA_REDUCED_ZONE_RATE = 0.14;
/** Most any one pose coordinate moves per tick while a zone is live, in scene units: never a cut. */
export const CAMERA_ZONE_MAX_STEP = 0.42;
export const CAMERA_REDUCED_ZONE_MAX_STEP = 0.3;
/** Height of the tallest fighter's head above its feet, in scene units. */
export const FIGHTER_TOP = 2.5;

/** Height of a full jump, which framing always leaves room for, so a jump never moves the camera. */
const JUMP_ROOM = 2.15;
/** Room kept beside a fighter's centre for limbs and props, in scene units. */
const FIGHTER_PAD_X = 0.75;
/** Room kept in front of a fighter's feet, in scene units. */
const FIGHTER_PAD_Z = 0.45;
/** Share of the way the pair's centre on screen leans to the arena's, which shows more floor. */
const ARENA_CENTER_PULL = 0.15;
const COORDS_PER_POINT = 3;
/** Two at the feet and two at the head. */
const POINTS_PER_FIGHTER = 4;
const MAX_ZONES = 3;
/** A box clipped by the four walls of a rectangle has at most eight corners. */
const POINTS_PER_ZONE = 8;
const FIGHTERS = 2;
/** Floor points a match mode can ask to keep in view: four items, or the safe floor's corners. */
const FLOOR_POINTS = 4;
const MAX_POINTS = FIGHTERS * POINTS_PER_FIGHTER + MAX_ZONES * POINTS_PER_ZONE + FLOOR_POINTS;
const HALF = 0.5;
const HALF_TURN_DEGREES = 180;
const DIRECTION_LENGTH = 1000;
const FLOOR_HALF_X = (ARENA_WIDTH * HALF) / WORLD_UNITS_PER_SCENE_UNIT;

/** Height of the HUD's bars at the top of a screen, plus a little air, in pixels. */
const HUD_BAND_PX = 118;
const HUD_BAND_MAX_SHARE = 0.31;
const BOTTOM_MARGIN = 0.03;
const SIDE_MARGIN = 0.04;
/** On-screen key sizes; a test ties these to SCREEN_KEY_CSS and so to styles.css. */
const KEY_MIN_PX = 48;
const KEY_MAX_PX = 64;
const KEY_WIDTH_PERCENT = 6.5;
const KEY_HEIGHT_PERCENT = 11;
const KEY_GAP_MIN_PX = 4;
const KEY_GAP_MAX_PX = 8;
const KEY_GAP_WIDTH_PERCENT = 0.7;
const KEYS_ACROSS = 3;
const PERCENT = 100;
/** The clamps styles.css must use for the keys, built from the numbers framing relies on. */
export const SCREEN_KEY_CSS = {
  size: `clamp(${KEY_MIN_PX}px, min(${KEY_WIDTH_PERCENT}vw, ${KEY_HEIGHT_PERCENT}vh), ${KEY_MAX_PX}px)`,
  gap: `clamp(${KEY_GAP_MIN_PX}px, ${KEY_GAP_WIDTH_PERCENT}vw, ${KEY_GAP_MAX_PX}px)`,
} as const;
/** Below this aspect the keys sit under the fight instead of either side of it. */
const LANDSCAPE_ASPECT = 1.2;
/** Space under a portrait fight for the keys, which also leaves the pill of Parry above them. */
const PORTRAIT_KEY_ROWS = 4;
const SCREEN_EDGE_PAD_PX = 8;

const TILT = (CAMERA_TILT_DEGREES * Math.PI) / HALF_TURN_DEGREES;
const SIN_TILT = Math.sin(TILT);
const COS_TILT = Math.cos(TILT);
const TAN_HALF_FOV = Math.tan((CAMERA_FOV_DEGREES * Math.PI) / (2 * HALF_TURN_DEGREES));

/** Where the camera is, in its own axes, and how it is turned. */
export interface CameraPose {
  /** Turn about the vertical axis, in radians. */
  yaw: number;
  side: number;
  rise: number;
  back: number;
}

/** Share of the screen kept clear of fighters along each edge, 0 to under 0.5. */
export interface SafeFrame {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** A scene point as the camera sees it: x and y from -1 to 1 on screen, depth along the view. */
export interface SeenPoint {
  x: number;
  y: number;
  depth: number;
}

/** A line from the camera through a point of the screen, in scene units. */
export interface ViewRay {
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirY: number;
  dirZ: number;
}

/** The camera's axes in the scene, for a yaw. */
interface Basis {
  rightX: number;
  rightZ: number;
  upX: number;
  upY: number;
  upZ: number;
  forwardX: number;
  forwardY: number;
  forwardZ: number;
}

/** One reused basis, as framing runs every frame; nothing keeps it past the call that asked. */
const sharedBasis: Basis = {
  rightX: 1,
  rightZ: 0,
  upX: 0,
  upY: COS_TILT,
  upZ: -SIN_TILT,
  forwardX: 0,
  forwardY: -SIN_TILT,
  forwardZ: -COS_TILT,
};

/** Works out the camera's axes for a yaw. */
function basisFor(yaw: number): Basis {
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  sharedBasis.rightX = cosYaw;
  sharedBasis.rightZ = -sinYaw;
  sharedBasis.upX = -sinYaw * SIN_TILT;
  sharedBasis.upZ = -cosYaw * SIN_TILT;
  sharedBasis.forwardX = -sinYaw * COS_TILT;
  sharedBasis.forwardZ = -cosYaw * COS_TILT;
  return sharedBasis;
}

/** Clips a floor polygon to one side of an axis-aligned wall; keep is the side to stay on. */
function clipToWall(
  polygon: ReadonlyArray<readonly [number, number]>,
  axis: 0 | 1,
  wall: number,
  keep: 1 | -1,
): Array<readonly [number, number]> {
  const kept: Array<readonly [number, number]> = [];
  polygon.forEach((point, index) => {
    const next = polygon[(index + 1) % polygon.length] ?? point;
    const pointGap = (point[axis] - wall) * keep;
    const nextGap = (next[axis] - wall) * keep;
    if (pointGap >= 0) kept.push(point);
    if (pointGap >= 0 !== nextGap >= 0) {
      const share = pointGap / (pointGap - nextGap);
      kept.push([lerp(point[0], next[0], share), lerp(point[1], next[1], share)]);
    }
  });
  return kept;
}

/** The part of a telegraph's box that lies on the arena floor, as world x and z corners. */
export function zoneOnFloor(telegraph: Telegraph): Array<readonly [number, number]> {
  const length = Math.hypot(telegraph.dirX, telegraph.dirZ) || DIRECTION_LENGTH;
  const unitX = telegraph.dirX / length;
  const unitZ = telegraph.dirZ / length;
  const reach = DIRECTION_LENGTH / length;
  const corner = (along: number, across: number): readonly [number, number] => [
    telegraph.originX + (unitX * along - unitZ * across) * reach,
    telegraph.originZ + (unitZ * along + unitX * across) * reach,
  ];
  const { near, far, halfDepth } = telegraph;
  let polygon: Array<readonly [number, number]> = [
    corner(near, -halfDepth),
    corner(far, -halfDepth),
    corner(far, halfDepth),
    corner(near, halfDepth),
  ];
  polygon = clipToWall(polygon, 0, 0, 1);
  polygon = clipToWall(polygon, 0, ARENA_WIDTH, -1);
  polygon = clipToWall(polygon, 1, 0, 1);
  return clipToWall(polygon, 1, ARENA_DEPTH, -1);
}

/** The points a pose must keep in view; one reusable buffer, so framing allocates little. */
export class FrameSubjects {
  readonly coords = new Float64Array(MAX_POINTS * COORDS_PER_POINT);
  count = 0;
  private fighterXTotal = 0;
  private fighterCount = 0;

  /** Forgets every subject. */
  clear(): void {
    this.count = 0;
    this.fighterXTotal = 0;
    this.fighterCount = 0;
  }

  /** Adds a fighter by its scene position; the head's room allows for a full jump at all times. */
  addFighter(sceneX: number, sceneZ: number): void {
    this.fighterXTotal += sceneX;
    this.fighterCount += 1;
    const top = FIGHTER_TOP + JUMP_ROOM;
    this.addPoint(sceneX - FIGHTER_PAD_X, 0, sceneZ + FIGHTER_PAD_Z);
    this.addPoint(sceneX + FIGHTER_PAD_X, 0, sceneZ + FIGHTER_PAD_Z);
    this.addPoint(sceneX - FIGHTER_PAD_X, top, sceneZ);
    this.addPoint(sceneX + FIGHTER_PAD_X, top, sceneZ);
  }

  /** Adds the part of a zone on the floor; zones past the pool's limit are not framed. */
  addZone(telegraph: Telegraph): void {
    for (const [x, z] of zoneOnFloor(telegraph)) {
      this.addPoint(worldToSceneX(x), 0, worldToSceneZ(z));
    }
  }

  /** Scene x halfway between the fighters. */
  fighterMidX(): number {
    return this.fighterCount === 0 ? 0 : this.fighterXTotal / this.fighterCount;
  }

  /** Adds one scene point, ignoring any past the buffer's end. */
  addPoint(x: number, y: number, z: number): void {
    if (this.count >= MAX_POINTS) return;
    const start = this.count * COORDS_PER_POINT;
    this.coords[start] = x;
    this.coords[start + 1] = y;
    this.coords[start + 2] = z;
    this.count += 1;
  }
}

/** The range of poses that keep every subject in the safe frame, at some fixed `back`. */
interface FrameLimits {
  /** Least `back` that can frame them all. */
  back: number;
  /** side + tanRight * back must be at least this, and tanLeft * back - side at least leftLimit. */
  rightLimit: number;
  leftLimit: number;
  /** rise + tanTop * back must be at least this, and tanBottom * back - rise at least bottomLimit. */
  topLimit: number;
  bottomLimit: number;
  tanRight: number;
  tanLeft: number;
  tanTop: number;
  tanBottom: number;
}

/** Works out the limits every subject puts on a camera with this yaw. */
function limitsFor(
  subjects: FrameSubjects,
  yaw: number,
  aspect: number,
  safe: SafeFrame,
): FrameLimits {
  const basis = basisFor(yaw);
  const tanRight = TAN_HALF_FOV * aspect * (1 - 2 * safe.right);
  const tanLeft = TAN_HALF_FOV * aspect * (1 - 2 * safe.left);
  const tanTop = TAN_HALF_FOV * (1 - 2 * safe.top);
  const tanBottom = TAN_HALF_FOV * (1 - 2 * safe.bottom);
  let rightLimit = Number.NEGATIVE_INFINITY;
  let leftLimit = Number.NEGATIVE_INFINITY;
  let topLimit = Number.NEGATIVE_INFINITY;
  let bottomLimit = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < subjects.count; i++) {
    const start = i * COORDS_PER_POINT;
    const x = subjects.coords[start] ?? 0;
    const y = subjects.coords[start + 1] ?? 0;
    const z = subjects.coords[start + 2] ?? 0;
    const across = x * basis.rightX + z * basis.rightZ;
    const upward = x * basis.upX + y * basis.upY + z * basis.upZ;
    const ahead = x * basis.forwardX + y * basis.forwardY + z * basis.forwardZ;
    rightLimit = Math.max(rightLimit, across - tanRight * ahead);
    leftLimit = Math.max(leftLimit, -across - tanLeft * ahead);
    topLimit = Math.max(topLimit, upward - tanTop * ahead);
    bottomLimit = Math.max(bottomLimit, -upward - tanBottom * ahead);
  }
  const back = Math.max(
    CAMERA_MIN_BACK,
    (rightLimit + leftLimit) / (tanRight + tanLeft),
    (topLimit + bottomLimit) / (tanTop + tanBottom),
  );
  return {
    back,
    rightLimit,
    leftLimit,
    topLimit,
    bottomLimit,
    tanRight,
    tanLeft,
    tanTop,
    tanBottom,
  };
}

/** Keeps a value between two ends. */
function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** The small yaw for a pair: past the arena's middle the camera looks back toward it. */
function yawFor(midX: number): number {
  return CAMERA_MAX_YAW * clamp(midX / FLOOR_HALF_X, -1, 1);
}

/** The pose that frames the subjects as tightly as the zoom limit allows. */
export function frameCamera(subjects: FrameSubjects, aspect: number, safe: SafeFrame): CameraPose {
  const yaw = yawFor(subjects.fighterMidX());
  const limits = limitsFor(subjects, yaw, aspect, safe);
  const { back } = limits;
  const lowSide = limits.rightLimit - limits.tanRight * back;
  const highSide = limits.tanLeft * back - limits.leftLimit;
  const lowRise = limits.topLimit - limits.tanTop * back;
  const highRise = limits.tanBottom * back - limits.bottomLimit;
  const side = clamp(lerp(lowSide, highSide, HALF) * (1 - ARENA_CENTER_PULL), lowSide, highSide);
  return { yaw, side, rise: lerp(lowRise, highRise, HALF), back };
}

/** Eases a pose toward a target by a share from smoothingFactor; changes the pose in place. */
export function followPose(pose: CameraPose, target: CameraPose, amount: number): void {
  pose.yaw = lerp(pose.yaw, target.yaw, amount);
  pose.side = lerp(pose.side, target.side, amount);
  pose.rise = lerp(pose.rise, target.rise, amount);
  pose.back = lerp(pose.back, target.back, amount);
}

/** What decides how fast the camera moves this frame. */
export interface CameraStepMode {
  /** True while any zone is on the floor, warning or live. */
  zonesLive: boolean;
  reduced: boolean;
}

/** One coordinate's move toward a target by a share, no further than a limit. */
function cappedStep(from: number, to: number, amount: number, limit: number): number {
  const step = (to - from) * amount;
  return from + Math.min(limit, Math.max(-limit, step));
}

/**
 * Moves the camera one frame. Zones arrive only through the target, at their own faster capped rate,
 * so a zone starting is a quick pull back and never a cut. `held` is what must never leave the frame:
 * the fighters, plus any zone already at its active tick.
 */
export function stepCamera(
  pose: CameraPose,
  target: CameraPose,
  held: FrameSubjects,
  aspect: number,
  safe: SafeFrame,
  elapsedTicks: number,
  mode: CameraStepMode,
): void {
  if (mode.zonesLive) {
    const rate = mode.reduced ? CAMERA_REDUCED_ZONE_RATE : CAMERA_ZONE_RATE;
    const perTick = mode.reduced ? CAMERA_REDUCED_ZONE_MAX_STEP : CAMERA_ZONE_MAX_STEP;
    const amount = smoothingFactor(rate, elapsedTicks);
    const limit = perTick * Math.max(0, elapsedTicks);
    pose.yaw = lerp(pose.yaw, target.yaw, amount);
    pose.side = cappedStep(pose.side, target.side, amount, limit);
    pose.rise = cappedStep(pose.rise, target.rise, amount, limit);
    pose.back = cappedStep(pose.back, target.back, amount, limit);
  } else {
    const rate = mode.reduced ? CAMERA_REDUCED_RATE : CAMERA_RATE;
    followPose(pose, target, smoothingFactor(rate, elapsedTicks));
  }
  holdInFrame(pose, held, aspect, safe);
}

/** Moves a lagging pose only as far as needed to keep every subject in the safe frame. */
export function holdInFrame(
  pose: CameraPose,
  subjects: FrameSubjects,
  aspect: number,
  safe: SafeFrame,
): void {
  const limits = limitsFor(subjects, pose.yaw, aspect, safe);
  pose.back = Math.max(pose.back, limits.back);
  pose.side = clamp(
    pose.side,
    limits.rightLimit - limits.tanRight * pose.back,
    limits.tanLeft * pose.back - limits.leftLimit,
  );
  pose.rise = clamp(
    pose.rise,
    limits.topLimit - limits.tanTop * pose.back,
    limits.tanBottom * pose.back - limits.bottomLimit,
  );
}

/** Scene position of the camera for a pose. */
export function cameraPosition(pose: CameraPose): { x: number; y: number; z: number } {
  const basis = basisFor(pose.yaw);
  return {
    x: pose.side * basis.rightX + pose.rise * basis.upX - pose.back * basis.forwardX,
    y: pose.rise * basis.upY - pose.back * basis.forwardY,
    z: pose.side * basis.rightZ + pose.rise * basis.upZ - pose.back * basis.forwardZ,
  };
}

/** Where a scene point lands on screen for a pose. */
export function projectPoint(
  pose: CameraPose,
  x: number,
  y: number,
  z: number,
  aspect: number,
): SeenPoint {
  const basis = basisFor(pose.yaw);
  const across = x * basis.rightX + z * basis.rightZ - pose.side;
  const upward = x * basis.upX + y * basis.upY + z * basis.upZ - pose.rise;
  const depth = x * basis.forwardX + y * basis.forwardY + z * basis.forwardZ + pose.back;
  return {
    x: across / (depth * TAN_HALF_FOV * aspect),
    y: upward / (depth * TAN_HALF_FOV),
    depth,
  };
}

/** The line of sight through a point of the screen, from -1 to 1 on each axis. */
export function viewRay(
  pose: CameraPose,
  aspect: number,
  screenX: number,
  screenY: number,
): ViewRay {
  const basis = basisFor(pose.yaw);
  const across = screenX * TAN_HALF_FOV * aspect;
  const upward = screenY * TAN_HALF_FOV;
  const dirX = basis.forwardX + across * basis.rightX + upward * basis.upX;
  const dirY = basis.forwardY + upward * basis.upY;
  const dirZ = basis.forwardZ + across * basis.rightZ + upward * basis.upZ;
  const length = Math.hypot(dirX, dirY, dirZ);
  return {
    ...cameraPosition(pose),
    dirX: dirX / length,
    dirY: dirY / length,
    dirZ: dirZ / length,
  };
}

/** The camera's pitch, for Three.js, which turns by yaw and then by this. */
export function cameraPitch(): number {
  return -TILT;
}

/** Width in pixels of one on-screen key, as styles.css works it out. */
function keySizePx(width: number, height: number): number {
  return clamp(
    Math.min((KEY_WIDTH_PERCENT * width) / PERCENT, (KEY_HEIGHT_PERCENT * height) / PERCENT),
    KEY_MIN_PX,
    KEY_MAX_PX,
  );
}

/** How much of a screen must stay clear of fighters: the HUD band, and the on-screen keys if any. */
export function safeFrameFor(width: number, height: number, hasScreenKeys: boolean): SafeFrame {
  const top = Math.min(HUD_BAND_MAX_SHARE, HUD_BAND_PX / height);
  const safe: SafeFrame = { top, bottom: BOTTOM_MARGIN, left: SIDE_MARGIN, right: SIDE_MARGIN };
  if (!hasScreenKeys) return safe;
  const key = keySizePx(width, height);
  const gap = clamp((KEY_GAP_WIDTH_PERCENT * width) / PERCENT, KEY_GAP_MIN_PX, KEY_GAP_MAX_PX);
  if (width / height < LANDSCAPE_ASPECT) {
    return { ...safe, bottom: (PORTRAIT_KEY_ROWS * (key + gap)) / height };
  }
  const cluster = (KEYS_ACROSS * key + (KEYS_ACROSS - 1) * gap + SCREEN_EDGE_PAD_PX) / width;
  return { ...safe, left: cluster, right: cluster };
}

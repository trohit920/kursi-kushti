/**
 * Pure maths behind the view: world-to-scene conversion, interpolation between ticks, frame-rate
 * independent smoothing and the turn of a fighter's body. Nothing here touches Three.js, so it can
 * be tested. Camera framing lives in cameraFraming.ts.
 */

import { ARENA_DEPTH, ARENA_WIDTH, FIGHTER_HALF_WIDTH } from '../core/constants';

/** World units per Three.js scene unit. */
export const WORLD_UNITS_PER_SCENE_UNIT = 100;

/** Outer radius of a fighter's feet ring: the true edge of the core's hurtbox, in scene units. */
export const FEET_RING_RADIUS = FIGHTER_HALF_WIDTH / WORLD_UNITS_PER_SCENE_UNIT;
/** Feet ring colours: player 1 teal and player 2 magenta, as their health bars. */
export const FEET_RING_COLORS: readonly [number, number] = [0x19d8c8, 0xf0339a];

/** Vertical field of view of the camera, in degrees. */
export const CAMERA_FOV_DEGREES = 36;

/** A longer move than this in one tick is a teleport (round reset), in world units. */
const TELEPORT_DISTANCE = 120;
const HALF = 0.5;
const FULL_TURN = 2 * Math.PI;
/**
 * How far a side-on fighter is turned toward the camera, in radians, so a caricature's face still
 * reads. It fades out as a fighter faces the camera or directly away, so a turn is never jumpy.
 */
const FACE_THE_CAMERA = 0.42;

/** Fighter position in world units. */
export interface WorldPosition {
  x: number;
  y: number;
  z: number;
}

/** Converts a world x to a scene x, with the arena centred on 0. */
export function worldToSceneX(worldX: number): number {
  return (worldX - ARENA_WIDTH * HALF) / WORLD_UNITS_PER_SCENE_UNIT;
}

/** Converts a world y to a scene y. */
export function worldToSceneY(worldY: number): number {
  return worldY / WORLD_UNITS_PER_SCENE_UNIT;
}

/** Converts a world z to a scene z, with the arena centred on 0 and low z far from the camera. */
export function worldToSceneZ(worldZ: number): number {
  return (worldZ - ARENA_DEPTH * HALF) / WORLD_UNITS_PER_SCENE_UNIT;
}

/** Linear interpolation from a to b. */
export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/** Interpolates a position between two ticks, into out when given; a teleport snaps instead of sliding. */
export function interpolatePosition(
  previous: WorldPosition,
  current: WorldPosition,
  alpha: number,
  out: WorldPosition = { x: 0, y: 0, z: 0 },
): WorldPosition {
  const distance = Math.hypot(
    current.x - previous.x,
    current.y - previous.y,
    current.z - previous.z,
  );
  const amount = distance > TELEPORT_DISTANCE ? 1 : Math.min(1, Math.max(0, alpha));
  out.x = lerp(previous.x, current.x, amount);
  out.y = lerp(previous.y, current.y, amount);
  out.z = lerp(previous.z, current.z, amount);
  return out;
}

/** Share of the gap to close after elapsedTicks, given the share closed per tick. */
export function smoothingFactor(ratePerTick: number, elapsedTicks: number): number {
  if (elapsedTicks <= 0) return 0;
  return 1 - (1 - ratePerTick) ** elapsedTicks;
}

/** Yaw that points a model's front (its local +z) along a facing vector on the floor. */
export function headingOf(facingX: number, facingZ: number): number {
  return Math.atan2(facingX, facingZ);
}

/** Goes from one angle toward another by a share, the short way round. */
export function lerpAngle(from: number, to: number, amount: number): number {
  const gap = ((((to - from + Math.PI) % FULL_TURN) + FULL_TURN) % FULL_TURN) - Math.PI;
  return from + gap * amount;
}

/**
 * The yaw to draw a fighter's body with: its heading, leaning toward the camera when side-on, plus
 * a pose's extra turn, signed by the side it faces. sin is what makes this continuous all the way
 * round: it passes through zero exactly where the fighter faces the camera or directly away.
 */
export function bodyYaw(heading: number, bodyTurn: number): number {
  return heading + Math.sin(heading) * (bodyTurn - FACE_THE_CAMERA);
}

/** How full a ground warning is: 0 when the move starts, 1 from its first active tick on. */
export function telegraphProgress(tick: number, activeTick: number, startup: number): number {
  if (startup <= 0) return 1;
  return Math.min(1, Math.max(0, (tick - (activeTick - startup)) / startup));
}

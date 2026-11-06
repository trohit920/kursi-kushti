/**
 * Pure maths behind the view: world-to-scene conversion, interpolation between ticks, frame-rate
 * independent smoothing and camera framing. Nothing here touches Three.js, so it can be tested.
 */

import { ARENA_WIDTH } from '../core/constants';

/** World units per Three.js scene unit. */
export const WORLD_UNITS_PER_SCENE_UNIT = 100;

/** Vertical field of view of the camera, in degrees. */
export const CAMERA_FOV_DEGREES = 32;

/** A longer move than this in one tick is a teleport (round reset), in world units. */
const TELEPORT_DISTANCE = 120;
/** Free space kept around the two fighters when framing, in scene units. */
const FRAME_MARGIN = 3;
/** Smallest height the camera shows, enough for a full jump under the HUD, in scene units. */
const MIN_VISIBLE_HEIGHT = 5.9;
/** How far the view may look past the arena wall, in scene units. */
const WALL_OVERSCAN = 1;
/** Fraction of the screen height kept below the ground line. */
const GROUND_SCREEN_FRACTION = 0.12;
const HALF = 0.5;
const HALF_TURN_DEGREES = 180;

/** Fighter position in world units. */
export interface WorldPosition {
  x: number;
  y: number;
}

/** Where the camera should sit, in scene units. */
export interface CameraFrame {
  centerX: number;
  distance: number;
  lookY: number;
}

/** Converts a world x to a scene x, with the arena centred on 0. */
export function worldToSceneX(worldX: number): number {
  return (worldX - ARENA_WIDTH * HALF) / WORLD_UNITS_PER_SCENE_UNIT;
}

/** Converts a world y to a scene y. */
export function worldToSceneY(worldY: number): number {
  return worldY / WORLD_UNITS_PER_SCENE_UNIT;
}

/** Linear interpolation from a to b. */
export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/** Interpolates a position between two ticks; a teleport snaps instead of sliding across. */
export function interpolatePosition(
  previous: WorldPosition,
  current: WorldPosition,
  alpha: number,
): WorldPosition {
  const distance = Math.hypot(current.x - previous.x, current.y - previous.y);
  if (distance > TELEPORT_DISTANCE) return { x: current.x, y: current.y };
  const amount = Math.min(1, Math.max(0, alpha));
  return { x: lerp(previous.x, current.x, amount), y: lerp(previous.y, current.y, amount) };
}

/** Share of the gap to close after elapsedTicks, given the share closed per tick. */
export function smoothingFactor(ratePerTick: number, elapsedTicks: number): number {
  if (elapsedTicks <= 0) return 0;
  return 1 - (1 - ratePerTick) ** elapsedTicks;
}

/** Works out the camera position that shows both fighters, at any screen aspect ratio. */
export function frameCamera(firstX: number, secondX: number, aspect: number): CameraFrame {
  const halfTangent = Math.tan((CAMERA_FOV_DEGREES * Math.PI) / (2 * HALF_TURN_DEGREES));
  const sceneFirst = worldToSceneX(firstX);
  const sceneSecond = worldToSceneX(secondX);
  const neededWidth = Math.abs(sceneFirst - sceneSecond) + FRAME_MARGIN;
  const distance = Math.max(neededWidth / aspect, MIN_VISIBLE_HEIGHT) / (2 * halfTangent);
  const halfWidth = distance * halfTangent * aspect;
  const edge = worldToSceneX(ARENA_WIDTH) + WALL_OVERSCAN;
  const centerLimit = Math.max(0, edge - halfWidth);
  const middle = (sceneFirst + sceneSecond) * HALF;
  const centerX = Math.min(centerLimit, Math.max(-centerLimit, middle));
  const visibleHeight = 2 * distance * halfTangent;
  return { centerX, distance, lookY: visibleHeight * (HALF - GROUND_SCREEN_FRACTION) };
}

/** How full a ground warning is: 0 when the move starts, 1 from its first active tick on. */
export function telegraphProgress(tick: number, activeTick: number, startup: number): number {
  if (startup <= 0) return 1;
  return Math.min(1, Math.max(0, (tick - (activeTick - startup)) / startup));
}

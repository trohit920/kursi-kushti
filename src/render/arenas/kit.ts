/**
 * What every arena is built from: the Arena contract the match view talks to, one assembly routine
 * that bakes static props and owns all disposal, and small placing helpers. The fighters roam a full
 * floor of 16 by 9 scene units, centred on the origin. Recipes lay flat things on that floor and
 * build the backdrop as they always did, and this routine moves the whole backdrop behind the floor.
 */

import * as THREE from 'three';
import { paintedTexture, place } from '../arenaProps';
import { Crowd, type CrowdLayout, type CrowdWings } from '../crowd';
import type { ArenaLights, LightPool } from '../lighting';
import {
  detailedMaterial,
  disposeTree,
  overlayMaterial,
  type SurfaceMaker,
  surfaceMaker,
} from '../materials';
import { mergeStaticMeshes } from '../mergeStatic';
import type { MapKind } from '../proceduralMaps';
import type { QualityConfig } from '../quality';

export const HALF = 0.5;

/** How far back the whole backdrop goes, so nothing stands in reach of a fighter on the floor. */
export const BACKDROP_SHIFT = -3;
/** Size of the ground the arena stands on, in scene units; wide enough for any camera pose. */
export const GROUND_WIDTH = 520;
export const GROUND_DEPTH = 130;
/** The ground's edge nearest the camera. */
export const GROUND_FRONT_Z = 90;
/** The painted horizon behind everything: open arenas show it and halls hide it behind a wall. */
export const SKY_WALL_Z = -36;
export const SKY_WALL_WIDTH = 520;
export const SKY_WALL_HEIGHT = 40;

const MAT_WIDTH = 16;
const MAT_DEPTH = 9;
const MAT_Y = 0.008;
/** One tile of the floor's maps every this many tiles a unit: four scene units to a tile. */
const MAT_TILES_PER_UNIT = 0.25;
const POOL_TEXTURE_SIZE = 128;
const POOL_SHOULDER = 0.45;
const POOL_Y = 0.014;
const MAT_EDGE_WIDTH = 0.2;
const MAT_EDGE_Y = 0.012;
/** Faint floor lines, whose only job is to show where a fighter stands in depth. */
const GRID_STEP_X = 2;
const GRID_STEP_Z = 1.5;
const GRID_LINE_WIDTH = 0.05;
const GRID_LINE_Y = 0.01;
const GRID_CENTER_WIDTH = 0.1;
/** How far a grid line's colour goes from the mat's toward the edge's, 0 to 1. */
const GRID_TINT = 0.28;

/** The stands down each side: the same for every arena. */
const WING_NEAR_X = 9.3;
const WING_ROW_DEPTH = 0.62;
const WING_ROW_RISE = 0.3;
const WING_ROWS = 3;
const WING_PER_ROW = 15;
const WING_START_Z = -4.9;
const WING_STEP_Z = 0.68;
const WING_SEAT_DROP = 0.3;
const WING_RISER_COLOR = 0x2b2533;
const WING_RISER_LENGTH = 11;
const WING_RISER_CENTER_Z = 0.1;
const WING_RAIL_HEIGHT = 0.42;
const WING_RAIL_DEPTH = 0.12;
const WING_RAIL_GAP = 0.45;
const SKY_TEXTURE_HEIGHT = 256;
const SKY_TEXTURE_WIDTH = 4;
const BANNER_TEXTURE_WIDTH = 1024;
const BANNER_TEXTURE_HEIGHT = 194;
const BANNER_FONT = '900 118px Impact, "Arial Black", sans-serif';
const BANNER_BORDER_PX = 12;
const BANNER_TEXT = 'BLAH BLAH BLAH';
const HEX_RADIX = 16;
const HEX_DIGITS = 6;
const POST_SEGMENTS = 8;
const BEAM_SEGMENTS = 14;

/** A built arena, as the match view sees it. */
export interface Arena {
  group: THREE.Group;
  background: THREE.Texture;
  lights: ArenaLights;
  /** Adopts a tier: what can change live does, and textures wait for the next arena. */
  applyQuality(quality: QualityConfig): void;
  /** Excites whoever is watching; amount is 0 to 1. */
  roar(amount: number): void;
  /** Advances anything that moves by the ticks since the last frame; holds still under reduced motion. */
  update(elapsedTicks: number, reduced: boolean): void;
  dispose(): void;
}

/** A prop that moves every frame, so it is not baked. */
export interface LiveProp {
  object: THREE.Object3D;
  update(elapsedTicks: number, reduced: boolean): void;
  dispose(): void;
}

/** What makes one arena different from another. */
export interface ArenaRecipe {
  skyStops: ReadonlyArray<readonly [number, string]>;
  lights: ArenaLights;
  /** What the fighting floor is made of. */
  floorLook: MapKind;
  /** The looks of the fighting floor. */
  floor(surface: SurfaceMaker): FloorStyle;
  /** Lays flat extras on the floor, such as puddles; they stay where they are put. */
  onFloor?(group: THREE.Group, surface: SurfaceMaker): void;
  /** Adds the backdrop, baked with the rest and moved behind the floor by BACKDROP_SHIFT. */
  dress(group: THREE.Group, surface: SurfaceMaker): void;
  /** Who is watching, or null for nobody. */
  crowd: CrowdLayout | null;
  /** Builds the moving prop, if the arena has one. */
  live?(): LiveProp;
}

/** Looks of the fighting floor. */
export interface FloorStyle {
  ground: THREE.Material;
  mat: number;
  /** How strongly the floor's relief catches the light. */
  matRelief: number;
  edgeBack: number;
  edgeFront: number;
}

/** Paints a top-to-bottom gradient for the scene background. */
function createSky(stops: ArenaRecipe['skyStops']): THREE.Texture {
  return paintedTexture(SKY_TEXTURE_WIDTH, SKY_TEXTURE_HEIGHT, (context) => {
    const gradient = context.createLinearGradient(0, 0, 0, SKY_TEXTURE_HEIGHT);
    for (const [stop, color] of stops) gradient.addColorStop(stop, color);
    context.fillStyle = gradient;
    context.fillRect(0, 0, SKY_TEXTURE_WIDTH, SKY_TEXTURE_HEIGHT);
  });
}

/** Paints a soft round patch of light, brightest in the middle. */
function createPoolTexture(): THREE.Texture {
  return paintedTexture(POOL_TEXTURE_SIZE, POOL_TEXTURE_SIZE, (context) => {
    const center = POOL_TEXTURE_SIZE * HALF;
    const glow = context.createRadialGradient(center, center, 0, center, center, center);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(POOL_SHOULDER, 'rgba(255,255,255,0.72)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, POOL_TEXTURE_SIZE, POOL_TEXTURE_SIZE);
  });
}

/** Adds patches of light on the floor, cheaper than real lamps and just as good on a flat floor. */
function addLightPools(group: THREE.Group, pools: readonly LightPool[]): void {
  if (pools.length === 0) return;
  const map = createPoolTexture();
  for (const pool of pools) {
    const material = overlayMaterial({
      map,
      color: pool.color,
      transparent: true,
      opacity: pool.strength,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const size = pool.radius * 2;
    flatAt(group, material, size, size, pool.x, POOL_Y, pool.z);
  }
}

/** Keeps every glowing thing in the set at its true colour, past the tone mapping. */
function keepGlowsUntoned(group: THREE.Group): void {
  group.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshBasicMaterial) {
      node.material.toneMapped = false;
    }
  });
}

/** The side stands every arena shares. */
const WINGS: CrowdWings = {
  seats: 2 * WING_ROWS * WING_PER_ROW,
  perRow: WING_PER_ROW,
  nearX: WING_NEAR_X,
  rowDepth: WING_ROW_DEPTH,
  rowRise: WING_ROW_RISE,
  startZ: WING_START_Z,
  stepZ: WING_STEP_Z,
};

/** A recipe's crowd as it sits in the arena: moved back with the backdrop, with stands down the sides. */
export function arenaCrowd(layout: CrowdLayout): CrowdLayout {
  return { ...layout, frontZ: layout.frontZ + BACKDROP_SHIFT, wings: WINGS };
}

/** Adds the stepped stands and rail down both sides of the floor. */
function addSideStands(group: THREE.Group, surface: SurfaceMaker, railColor: number): void {
  const riser = surface(WING_RISER_COLOR);
  const rail = surface(railColor);
  for (const side of [-1, 1]) {
    for (let row = 0; row < WING_ROWS; row++) {
      const height = WING_SEAT_DROP + row * WING_ROW_RISE;
      const x = side * (WING_NEAR_X + row * WING_ROW_DEPTH);
      boxOn(group, riser, [WING_ROW_DEPTH, height, WING_RISER_LENGTH], x, 0, WING_RISER_CENTER_Z);
    }
    boxOn(
      group,
      rail,
      [WING_RAIL_DEPTH, WING_RAIL_HEIGHT, WING_RISER_LENGTH],
      side * (WING_NEAR_X - WING_RAIL_GAP),
      0,
      WING_RISER_CENTER_Z,
    );
  }
}

/** Adds the painted horizon behind everything. */
function addSkyWall(group: THREE.Group, sky: THREE.Texture): void {
  place(
    group,
    new THREE.PlaneGeometry(SKY_WALL_WIDTH, SKY_WALL_HEIGHT),
    overlayMaterial({ map: sky }),
    0,
    SKY_WALL_HEIGHT * HALF,
    SKY_WALL_Z,
  );
}

/** Waits between the steps of a long build, so nothing else has to wait for all of it. */
export type BuildPace = () => Promise<void>;

/** Builds an arena from its recipe, a step at a time, and owns the release of everything in it. */
export async function buildArena(
  recipe: ArenaRecipe,
  quality: QualityConfig,
  pace: BuildPace,
): Promise<Arena> {
  const surface = surfaceMaker(quality);
  const group = new THREE.Group();
  const style = recipe.floor(surface);
  addFightFloor(group, surface, style, recipe.floorLook, quality);
  addLightPools(group, recipe.lights.pools ?? []);
  recipe.onFloor?.(group, surface);
  group.traverse((node) => {
    node.receiveShadow = true;
  });
  addSideStands(group, surface, style.edgeFront);
  await pace();
  const backdrop = new THREE.Group();
  backdrop.position.z = BACKDROP_SHIFT;
  group.add(backdrop);
  recipe.dress(backdrop, surface);
  await pace();
  const background = createSky(recipe.skyStops);
  addSkyWall(group, background);
  keepGlowsUntoned(group);
  mergeStaticMeshes(group);
  backdrop.removeFromParent();
  await pace();
  const crowd =
    recipe.crowd === null
      ? null
      : new Crowd(surface, arenaCrowd(recipe.crowd), quality.crowdDensity);
  if (crowd !== null) group.add(crowd.group);
  const live = recipe.live?.() ?? null;
  if (live !== null) group.add(live.object);
  return {
    group,
    background,
    lights: recipe.lights,
    applyQuality: (next) => crowd?.setDensity(next.crowdDensity),
    roar: (amount) => crowd?.roar(amount),
    update: (elapsedTicks, reduced) => {
      crowd?.update(elapsedTicks, reduced);
      live?.update(elapsedTicks, reduced);
    },
    dispose: () => {
      live?.dispose();
      disposeTree(group);
      background.dispose();
    },
  };
}

/** Lays a flat plane on the floor. */
export function flatAt(
  group: THREE.Group,
  material: THREE.Material,
  width: number,
  depth: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = place(group, new THREE.PlaneGeometry(width, depth), material, x, y, z);
  mesh.rotation.x = -Math.PI * HALF;
  return mesh;
}

/** Stands a box on a height: y is where its base sits. */
export function boxOn(
  group: THREE.Group,
  material: THREE.Material,
  size: readonly [number, number, number],
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const [width, height, depth] = size;
  const geometry = new THREE.BoxGeometry(width, height, depth);
  return place(group, geometry, material, x, y + height * HALF, z);
}

/** Stands a round post on a height: y is where its base sits. */
export function postOn(
  group: THREE.Group,
  material: THREE.Material,
  radius: number,
  height: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, POST_SEGMENTS);
  return place(group, geometry, material, x, y + height * HALF, z);
}

/** A colour part of the way from one to another. */
function mixColor(from: number, to: number, share: number): number {
  return new THREE.Color(from).lerp(new THREE.Color(to), share).getHex();
}

/** Adds faint lines across the mat at even steps, and a bolder line and halfway mark. */
function addFloorGrid(group: THREE.Group, surface: SurfaceMaker, style: FloorStyle): void {
  const line = surface(mixColor(style.mat, style.edgeFront, GRID_TINT));
  const halfX = MAT_WIDTH * HALF;
  const halfZ = MAT_DEPTH * HALF;
  for (let x = -halfX + GRID_STEP_X; x < halfX; x += GRID_STEP_X) {
    const width = x === 0 ? GRID_CENTER_WIDTH : GRID_LINE_WIDTH;
    flatAt(group, line, width, MAT_DEPTH, x, GRID_LINE_Y, 0);
  }
  for (let z = -halfZ + GRID_STEP_Z; z < halfZ; z += GRID_STEP_Z) {
    flatAt(group, line, MAT_WIDTH, GRID_LINE_WIDTH, 0, GRID_LINE_Y, z);
  }
}

/** Adds the wide ground and the fighting floor, with an edge line all the way round. */
function addFightFloor(
  group: THREE.Group,
  surface: SurfaceMaker,
  style: FloorStyle,
  floorLook: MapKind,
  quality: QualityConfig,
): void {
  const groundZ = GROUND_FRONT_Z - GROUND_DEPTH * HALF;
  flatAt(group, style.ground, GROUND_WIDTH, GROUND_DEPTH, 0, 0, groundZ);
  const mat = detailedMaterial(style.mat, floorLook, MAT_TILES_PER_UNIT, style.matRelief, quality);
  flatAt(group, mat, MAT_WIDTH, MAT_DEPTH, 0, MAT_Y, 0);
  addFloorGrid(group, surface, style);
  const halfX = MAT_WIDTH * HALF;
  const halfZ = MAT_DEPTH * HALF;
  const edgeLength = MAT_WIDTH + MAT_EDGE_WIDTH;
  const edgeBack = surface(style.edgeBack);
  const edgeFront = surface(style.edgeFront);
  flatAt(group, edgeBack, edgeLength, MAT_EDGE_WIDTH, 0, MAT_EDGE_Y, -halfZ);
  flatAt(group, edgeFront, edgeLength, MAT_EDGE_WIDTH, 0, MAT_EDGE_Y, halfZ);
  for (const side of [-1, 1]) {
    flatAt(group, edgeFront, MAT_EDGE_WIDTH, MAT_DEPTH, side * halfX, MAT_EDGE_Y, 0);
  }
}

/** Formats a 0xRRGGBB colour for a canvas. */
export function cssHex(color: number): string {
  return `#${color.toString(HEX_RADIX).padStart(HEX_DIGITS, '0')}`;
}

/** Paints the one piece of text arenas may carry: the comic banner, in two colours. */
export function createBannerTexture(paper: number, ink: number): THREE.Texture {
  return paintedTexture(BANNER_TEXTURE_WIDTH, BANNER_TEXTURE_HEIGHT, (context) => {
    context.fillStyle = cssHex(ink);
    context.fillRect(0, 0, BANNER_TEXTURE_WIDTH, BANNER_TEXTURE_HEIGHT);
    context.fillStyle = cssHex(paper);
    context.fillRect(
      BANNER_BORDER_PX,
      BANNER_BORDER_PX,
      BANNER_TEXTURE_WIDTH - 2 * BANNER_BORDER_PX,
      BANNER_TEXTURE_HEIGHT - 2 * BANNER_BORDER_PX,
    );
    context.fillStyle = cssHex(ink);
    context.font = BANNER_FONT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(BANNER_TEXT, BANNER_TEXTURE_WIDTH * HALF, BANNER_TEXTURE_HEIGHT * HALF);
  });
}

/** Paints a tiled texture for a floor, repeating as often as asked across the plane. */
export function tiledTexture(
  size: number,
  repeatX: number,
  repeatY: number,
  paint: (context: CanvasRenderingContext2D) => void,
): THREE.Texture {
  const texture = paintedTexture(size, size, paint);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

/** Adds a soft see-through beam of light from a lamp toward a floor point. */
export function addBeam(
  group: THREE.Group,
  material: THREE.Material,
  lamp: readonly [number, number, number],
  floor: readonly [number, number, number],
  radii: readonly [number, number],
): void {
  const from = new THREE.Vector3(...lamp);
  const to = new THREE.Vector3(...floor);
  const length = from.distanceTo(to);
  const geometry = new THREE.CylinderGeometry(radii[0], radii[1], length, BEAM_SEGMENTS, 1, true);
  const beam = place(group, geometry, material, 0, 0, 0);
  beam.position.copy(from).lerp(to, HALF);
  const direction = from.clone().sub(to).normalize();
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
}

/**
 * Draws the ground warnings of specials and supers as true oriented boxes: each band stands on the
 * telegraph's origin, turned along its direction, with a dark base, a fill that grows from the near
 * edge as the move approaches, bright edges, and a low rim of light that rises with the fill. Super
 * zones are gold and special zones hot magenta. A small fixed pool of bands is reused, so a long
 * match allocates nothing after start-up, and clipping planes stop a box at the floor's edges.
 */

import * as THREE from 'three';
import { ARENA_DEPTH, ARENA_WIDTH } from '../core/constants';
import { getMove } from '../core/data/moves';
import { DIRECTION_SCALE } from '../core/geometry';
import type { Telegraph } from '../core/types';
import { disposeTree, overlayMaterial } from './materials';
import {
  telegraphProgress,
  WORLD_UNITS_PER_SCENE_UNIT,
  worldToSceneX,
  worldToSceneZ,
} from './viewMath';

/** Bands that can show at once: two fighters, one move each, with one spare. */
const POOL_SIZE = 3;
const SPECIAL_COLOR = 0xff2fa0;
const SUPER_COLOR = 0xffc22e;
const WARM_WHITE = 0xfff4d6;
/** Dark floor tint under the fill, so a bright fill stands out on any arena floor. */
const BASE_TINT = 0x17121f;
const BORDER_THICKNESS = 0.1;
const BORDER_LIFT = 0.035;
/** Tallest the rim gets, in scene units: low enough never to hide a fighter's body. */
const RIM_MAX_HEIGHT = 1.2;
const RIM_MIN_SHARE = 0.18;
const BASE_OPACITY = 0.62;
const FILL_OPACITY = 0.82;
const RIM_OPACITY = 0.78;
const PULSE_BASE_RATE = 0.28;
const PULSE_EXTRA_RATE = 0.5;
const PULSE_DEPTH = 0.3;
const ACTIVE_PULSE_RATE = 1.4;
const GRADIENT_SIZE = 64;
const HALF = 0.5;
const ABOVE_FLOOR = 0.02;
const FILL_LIFT = 0.012;
const SMALLEST_FILL = 0.001;
/** Draw order after the arena's own see-through things and before the fighters' shadows. */
const BASE_ORDER = 1;
const FILL_ORDER = 2;
const BORDER_ORDER = 3;
const RIM_ORDER = 4;
/** The walls of the rim: its corners on the floor as local x and z, each with its top. */
const RIM_CORNERS: ReadonlyArray<readonly [number, number]> = [
  [-HALF, -HALF],
  [HALF, -HALF],
  [HALF, HALF],
  [-HALF, HALF],
];
const VERTICES_PER_WALL = 4;
const COORDS_PER_VERTEX = 3;
const UV_COORDS = 2;
const NORMAL_COORDS = 3;

/** One reusable warning band and its parts. */
export interface ZoneBand {
  group: THREE.Group;
  base: THREE.Mesh;
  fill: THREE.Mesh;
  rim: THREE.Mesh;
  borders: THREE.Mesh[];
  materials: BandMaterials;
}

/** The four materials of a band: floor tint, growing fill, light rim and bright edges. */
interface BandMaterials {
  base: THREE.MeshBasicMaterial;
  fill: THREE.MeshBasicMaterial;
  rim: THREE.MeshBasicMaterial;
  edge: THREE.MeshBasicMaterial;
}

/** A material that is flat-coloured, unaffected by lights, see-through and cut at the floor's edge. */
function flatMaterial(
  opacity: number,
  clips: readonly THREE.Plane[],
  map: THREE.Texture | null = null,
): THREE.MeshBasicMaterial {
  return overlayMaterial({
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    clippingPlanes: [...clips],
    map,
  });
}

/** A texture that is opaque at the bottom and fades to nothing at the top, for the rim. */
function createFadeTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = GRADIENT_SIZE;
  const context = canvas.getContext('2d');
  if (context !== null) {
    const gradient = context.createLinearGradient(0, 0, 0, GRADIENT_SIZE);
    gradient.addColorStop(0, 'rgba(255,255,255,0.15)');
    gradient.addColorStop(1, 'rgba(255,255,255,1)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 1, GRADIENT_SIZE);
  }
  return new THREE.CanvasTexture(canvas);
}

/** A unit square lying flat on the floor (x length, z width), centred on its origin. */
function floorQuad(material: THREE.Material, order: number): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI * HALF);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = order;
  return mesh;
}

/** Four upright walls round a unit square, open at the top, with the fade's opaque end at the floor. */
function rimGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  RIM_CORNERS.forEach(([x, z], index) => {
    const [nextX, nextZ] = RIM_CORNERS[(index + 1) % RIM_CORNERS.length] ?? [x, z];
    const start = positions.length / COORDS_PER_VERTEX;
    positions.push(x, 0, z, nextX, 0, nextZ, nextX, 1, nextZ, x, 1, z);
    for (let i = 0; i < VERTICES_PER_WALL; i++) normals.push(0, 0, 1);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, COORDS_PER_VERTEX));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, NORMAL_COORDS));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, UV_COORDS));
  geometry.setIndex(indices);
  return geometry;
}

/** Builds one band with all its parts hidden; clips are the planes that cut it at the floor's edge. */
export function createZoneBand(
  fade: THREE.Texture | null,
  clips: readonly THREE.Plane[],
): ZoneBand {
  const materials: BandMaterials = {
    base: flatMaterial(BASE_OPACITY, clips),
    fill: flatMaterial(FILL_OPACITY, clips),
    rim: flatMaterial(RIM_OPACITY, clips, fade),
    edge: flatMaterial(1, clips),
  };
  const base = floorQuad(materials.base, BASE_ORDER);
  const fill = floorQuad(materials.fill, FILL_ORDER);
  const rim = new THREE.Mesh(rimGeometry(), materials.rim);
  rim.renderOrder = RIM_ORDER;
  const borders = [0, 1, 2, 3].map(() => floorQuad(materials.edge, BORDER_ORDER));
  const group = new THREE.Group();
  group.add(base, fill, rim, ...borders);
  group.visible = false;
  return { group, base, fill, rim, borders, materials };
}

/** Colour of a warning: gold for a super, hot magenta for everything else. */
function colorFor(moveId: string): number {
  return getMove(moveId).kind === 'super' ? SUPER_COLOR : SPECIAL_COLOR;
}

/**
 * Lays a band over a telegraph's box. The core's hit test measures with its direction, whose length
 * is only nearly 1000, so every measure is stretched by the same tiny share to land on its boundary.
 */
export function layoutZoneBand(band: ZoneBand, telegraph: Telegraph, progress: number): void {
  const { dirX, dirZ } = telegraph;
  const length = Math.hypot(dirX, dirZ) || DIRECTION_SCALE;
  const toScene = DIRECTION_SCALE / length / WORLD_UNITS_PER_SCENE_UNIT;
  const near = telegraph.near * toScene;
  const far = telegraph.far * toScene;
  const width = 2 * telegraph.halfDepth * toScene;
  const span = far - near;
  const middle = (near + far) * HALF;
  band.group.position.set(worldToSceneX(telegraph.originX), 0, worldToSceneZ(telegraph.originZ));
  band.group.rotation.y = Math.atan2(-dirZ, dirX);
  band.group.updateMatrix();
  band.base.position.set(middle, ABOVE_FLOOR, 0);
  band.base.scale.set(span, 1, width);
  const filled = Math.max(span * progress, SMALLEST_FILL);
  band.fill.position.set(near + filled * HALF, ABOVE_FLOOR + FILL_LIFT, 0);
  band.fill.scale.set(filled, 1, width);
  const [farEdge, nearEdge, leftEdge, rightEdge] = band.borders;
  const lift = ABOVE_FLOOR + BORDER_LIFT;
  farEdge?.position.set(far, lift, 0);
  farEdge?.scale.set(BORDER_THICKNESS, 1, width);
  nearEdge?.position.set(near, lift, 0);
  nearEdge?.scale.set(BORDER_THICKNESS, 1, width);
  leftEdge?.position.set(middle, lift, -width * HALF);
  leftEdge?.scale.set(span, 1, BORDER_THICKNESS);
  rightEdge?.position.set(middle, lift, width * HALF);
  rightEdge?.scale.set(span, 1, BORDER_THICKNESS);
  const height = RIM_MAX_HEIGHT * (RIM_MIN_SHARE + (1 - RIM_MIN_SHARE) * progress);
  band.rim.position.set(middle, 0, 0);
  band.rim.scale.set(span, height, width);
}

/** The four planes that keep a band on the arena floor, in scene units. */
function floorClips(): THREE.Plane[] {
  const halfX = (ARENA_WIDTH * HALF) / WORLD_UNITS_PER_SCENE_UNIT;
  const halfZ = (ARENA_DEPTH * HALF) / WORLD_UNITS_PER_SCENE_UNIT;
  return [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), halfX),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), halfX),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), halfZ),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), halfZ),
  ];
}

/** Owns the pooled warning bands and keeps them in step with the match's telegraphs. */
export class TelegraphView {
  private readonly bands: ZoneBand[];
  private readonly fade = createFadeTexture();
  private readonly group = new THREE.Group();
  private readonly reduceMotion: () => boolean;

  constructor(scene: THREE.Scene, reduceMotion: () => boolean) {
    this.reduceMotion = reduceMotion;
    const clips = floorClips();
    this.bands = Array.from({ length: POOL_SIZE }, () => createZoneBand(this.fade, clips));
    for (const band of this.bands) this.group.add(band.group);
    scene.add(this.group);
  }

  /** Shows one band per telegraph; tick may be fractional, for smooth fill between steps. */
  sync(telegraphs: readonly Telegraph[], tick: number): void {
    this.bands.forEach((band, index) => {
      const telegraph = telegraphs[index];
      const visible = telegraph !== undefined && tick < telegraph.endTick;
      band.group.visible = visible;
      if (visible) this.paint(band, telegraph, tick);
    });
  }

  /** Releases geometry, materials and the shared texture. */
  dispose(): void {
    disposeTree(this.group);
    this.fade.dispose();
    this.group.removeFromParent();
  }

  /** Sets colour, layout and pulse of a band for a telegraph at a tick. */
  private paint(band: ZoneBand, telegraph: Telegraph, tick: number): void {
    const startup = getMove(telegraph.moveId).startup;
    const progress = telegraphProgress(tick, telegraph.activeTick, startup);
    const live = tick >= telegraph.activeTick;
    layoutZoneBand(band, telegraph, progress);
    const { base, fill, rim, edge } = band.materials;
    const color = colorFor(telegraph.moveId);
    for (const material of [fill, rim, edge]) material.color.setHex(color);
    base.color.setHex(BASE_TINT);
    const rate = live ? ACTIVE_PULSE_RATE : PULSE_BASE_RATE + PULSE_EXTRA_RATE * progress;
    const gain = 1 + (this.reduceMotion() ? 0 : PULSE_DEPTH * Math.sin(tick * rate));
    base.opacity = BASE_OPACITY * gain;
    fill.opacity = Math.min(1, FILL_OPACITY * gain);
    rim.opacity = RIM_OPACITY * gain;
    if (live) fill.color.setHex(WARM_WHITE);
  }
}

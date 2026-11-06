/**
 * Draws the ground warnings of specials and supers. Each is a bordered band across the zone's true
 * x range on the floor, a fill that grows as the move approaches, and a tall light curtain and end
 * posts that rise with the fill so the zone also reads from the side camera. Super zones are gold
 * and special zones hot magenta. A small fixed pool of bands is reused, so a long match allocates
 * nothing after start-up.
 */

import * as THREE from 'three';
import { getMove } from '../core/data/moves';
import type { Telegraph } from '../core/types';
import { disposeTree } from './toon';
import { telegraphProgress, worldToSceneX } from './viewMath';

/** Bands that can show at once: two fighters, one move each, with one spare. */
const POOL_SIZE = 3;
const SPECIAL_COLOR = 0xff2fa0;
const SUPER_COLOR = 0xffc22e;
const WARM_WHITE = 0xfff4d6;
/** Dark floor tint under the fill, so a bright fill stands out on the sandy arena floor. */
const BASE_TINT = 0x17121f;
/** Depth of the band across the arena floor, in scene units. */
const BAND_DEPTH = 1.5;
/** Depth of the bright end lines, which sit on the fighters' plane (z = 0), in scene units. */
const EDGE_LINE_DEPTH = 0.9;
const BORDER_THICKNESS = 0.16;
const BORDER_HEIGHT = 0.03;
const POST_WIDTH = 0.14;
const POST_MAX_HEIGHT = 2.4;
const CURTAIN_MIN_SHARE = 0.18;
const BASE_OPACITY = 0.62;
const FILL_OPACITY = 0.82;
const CURTAIN_OPACITY = 0.78;
const PULSE_BASE_RATE = 0.28;
const PULSE_EXTRA_RATE = 0.5;
const PULSE_DEPTH = 0.3;
const ACTIVE_PULSE_RATE = 1.4;
const GRADIENT_SIZE = 64;
const HALF = 0.5;
const ABOVE_FLOOR = 0.02;
const FILL_LIFT = 0.025;
const WALL_BACK_SHIFT = 0.05;

/** One reusable warning band and its parts. */
interface Band {
  group: THREE.Group;
  base: THREE.Mesh;
  fill: THREE.Mesh;
  curtain: THREE.Mesh;
  borders: THREE.Mesh[];
  posts: THREE.Mesh[];
  materials: BandMaterials;
}

/** The four materials of a band: floor tint, growing fill, light curtain and bright edges. */
interface BandMaterials {
  base: THREE.MeshBasicMaterial;
  fill: THREE.MeshBasicMaterial;
  curtain: THREE.MeshBasicMaterial;
  edge: THREE.MeshBasicMaterial;
}

/** A material that is flat-coloured, unaffected by lights and see-through. */
function flatMaterial(opacity: number, map: THREE.Texture | null = null): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    map,
  });
}

/** A texture that is opaque at the bottom and fades to nothing at the top, for the curtain. */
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

/** A unit square lying flat on the floor (x width, z depth). */
function floorQuad(material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI * HALF);
  return new THREE.Mesh(geometry, material);
}

/** A unit square standing upright facing the camera, with its bottom edge at y = 0. */
function uprightQuad(material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.translate(0, HALF, 0);
  return new THREE.Mesh(geometry, material);
}

/** Builds one band with all its parts hidden. */
function createBand(fade: THREE.Texture): Band {
  const baseMaterial = flatMaterial(BASE_OPACITY);
  const fillMaterial = flatMaterial(FILL_OPACITY);
  const curtainMaterial = flatMaterial(CURTAIN_OPACITY, fade);
  const edgeMaterial = flatMaterial(1);
  const base = floorQuad(baseMaterial);
  const fill = floorQuad(fillMaterial);
  const curtain = uprightQuad(curtainMaterial);
  const borders = [0, 1, 2, 3].map(() => floorQuad(edgeMaterial));
  const posts = [0, 1].map(() => uprightQuad(edgeMaterial));
  const group = new THREE.Group();
  group.add(base, fill, curtain, ...borders, ...posts);
  group.visible = false;
  return {
    group,
    base,
    fill,
    curtain,
    borders,
    posts,
    materials: {
      base: baseMaterial,
      fill: fillMaterial,
      curtain: curtainMaterial,
      edge: edgeMaterial,
    },
  };
}

/** Colour of a warning: gold for a super, hot magenta for everything else. */
function colorFor(moveId: string): number {
  return getMove(moveId).kind === 'super' ? SUPER_COLOR : SPECIAL_COLOR;
}

/** Lays the band's parts out over the zone from x0 to x1 (scene units). */
function layoutBand(band: Band, left: number, right: number, progress: number): void {
  const width = right - left;
  const center = (left + right) * HALF;
  const halfDepth = BAND_DEPTH * HALF;
  band.base.position.set(center, ABOVE_FLOOR, 0);
  band.base.scale.set(width, 1, BAND_DEPTH);
  band.fill.position.set(center, ABOVE_FLOOR + FILL_LIFT, 0);
  band.fill.scale.set(Math.max(width * progress, 0.001), 1, BAND_DEPTH);
  const [front, back, leftEdge, rightEdge] = band.borders;
  front?.position.set(center, ABOVE_FLOOR + BORDER_HEIGHT, halfDepth);
  front?.scale.set(width, 1, BORDER_THICKNESS);
  back?.position.set(center, ABOVE_FLOOR + BORDER_HEIGHT, -halfDepth);
  back?.scale.set(width, 1, BORDER_THICKNESS);
  leftEdge?.position.set(left, ABOVE_FLOOR + BORDER_HEIGHT, 0);
  leftEdge?.scale.set(BORDER_THICKNESS, 1, EDGE_LINE_DEPTH);
  rightEdge?.position.set(right, ABOVE_FLOOR + BORDER_HEIGHT, 0);
  rightEdge?.scale.set(BORDER_THICKNESS, 1, EDGE_LINE_DEPTH);
  const height = POST_MAX_HEIGHT * (CURTAIN_MIN_SHARE + (1 - CURTAIN_MIN_SHARE) * progress);
  band.curtain.position.set(center, 0, -halfDepth - WALL_BACK_SHIFT);
  band.curtain.scale.set(width, height, 1);
  band.posts[0]?.position.set(left, 0, 0);
  band.posts[0]?.scale.set(POST_WIDTH, height, 1);
  band.posts[1]?.position.set(right, 0, 0);
  band.posts[1]?.scale.set(POST_WIDTH, height, 1);
}

/** Owns the pooled warning bands and keeps them in step with the match's telegraphs. */
export class TelegraphView {
  private readonly bands: Band[];
  private readonly fade = createFadeTexture();
  private readonly group = new THREE.Group();
  private readonly reduceMotion: () => boolean;

  constructor(scene: THREE.Scene, reduceMotion: () => boolean) {
    this.reduceMotion = reduceMotion;
    this.bands = Array.from({ length: POOL_SIZE }, () => createBand(this.fade));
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
  private paint(band: Band, telegraph: Telegraph, tick: number): void {
    const startup = getMove(telegraph.moveId).startup;
    const progress = telegraphProgress(tick, telegraph.activeTick, startup);
    const live = tick >= telegraph.activeTick;
    layoutBand(band, worldToSceneX(telegraph.x0), worldToSceneX(telegraph.x1), progress);
    const { base, fill, curtain, edge } = band.materials;
    const color = colorFor(telegraph.moveId);
    for (const material of [fill, curtain, edge]) material.color.setHex(color);
    base.color.setHex(BASE_TINT);
    const rate = live ? ACTIVE_PULSE_RATE : PULSE_BASE_RATE + PULSE_EXTRA_RATE * progress;
    const gain = 1 + (this.reduceMotion() ? 0 : PULSE_DEPTH * Math.sin(tick * rate));
    base.opacity = BASE_OPACITY * gain;
    fill.opacity = Math.min(1, FILL_OPACITY * gain);
    curtain.opacity = CURTAIN_OPACITY * gain;
    if (live) fill.color.setHex(WARM_WHITE);
  }
}

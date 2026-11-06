/**
 * Draws the floor of No Man Standing: a hot tint on the ground that hurts, a bright edge round the
 * safe floor, and a pulsing amber band and edge on the ground the next step will take. Four instanced
 * meshes cover it all, so the view costs four draw calls however the floor stands.
 */

import * as THREE from 'three';
import { ARENA_DEPTH, ARENA_WIDTH } from '../core/constants';
import type { FloorRect, NoMansRules } from '../core/modes/modeTypes';
import { disposeTree, overlayMaterial } from './materials';
import { WORLD_UNITS_PER_SCENE_UNIT, worldToSceneX, worldToSceneZ } from './viewMath';

const WHOLE_FLOOR: FloorRect = { minX: 0, maxX: ARENA_WIDTH, minZ: 0, maxZ: ARENA_DEPTH };
const HAZARD_COLOR = 0xff3b30;
const HAZARD_OPACITY = 0.34;
const WARN_BAND_COLOR = 0xffc22e;
const WARN_BAND_OPACITY = 0.36;
const WARN_PULSE_DEPTH = 0.45;
const WARN_PULSE_RATE = 0.22;
const SAFE_EDGE_COLOR = 0x7fe9df;
const WARN_EDGE_COLOR = 0xfff1b0;
/** Edge thickness, in world units. */
const EDGE_WIDTH = 16;
const HAZARD_Y = 0.02;
const WARN_BAND_Y = 0.024;
const SAFE_EDGE_Y = 0.028;
const WARN_EDGE_Y = 0.032;
const BANDS_PER_RING = 4;
const HALF = 0.5;
/** Draw order after the arena's own see-through things and before the fighters' shadows. */
const RING_ORDER = 1;

const scratchMatrix = new THREE.Matrix4();
const scratchPosition = new THREE.Vector3();
const scratchScale = new THREE.Vector3();
const scratchQuaternion = new THREE.Quaternion();

/** One flat ring round a rectangle, made of four quads. */
function createRing(color: number, opacity: number, y: number): THREE.InstancedMesh {
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI * HALF);
  const material = overlayMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const ring = new THREE.InstancedMesh(geometry, material, BANDS_PER_RING);
  ring.position.y = y;
  ring.frustumCulled = false;
  ring.renderOrder = RING_ORDER;
  ring.visible = false;
  return ring;
}

/** Writes one quad of a ring, from world corners. */
function setQuad(
  ring: THREE.InstancedMesh,
  index: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): void {
  scratchPosition.set(worldToSceneX((minX + maxX) * HALF), 0, worldToSceneZ((minZ + maxZ) * HALF));
  scratchScale.set(
    (maxX - minX) / WORLD_UNITS_PER_SCENE_UNIT,
    1,
    (maxZ - minZ) / WORLD_UNITS_PER_SCENE_UNIT,
  );
  scratchMatrix.compose(scratchPosition, scratchQuaternion, scratchScale);
  ring.setMatrixAt(index, scratchMatrix);
}

/** Lays a ring on the ground between an outer and an inner rectangle. */
function layRing(ring: THREE.InstancedMesh, outer: FloorRect, inner: FloorRect): void {
  setQuad(ring, 0, outer.minX, outer.maxX, outer.minZ, inner.minZ);
  setQuad(ring, 1, outer.minX, outer.maxX, inner.maxZ, outer.maxZ);
  setQuad(ring, 2, outer.minX, inner.minX, inner.minZ, inner.maxZ);
  setQuad(ring, 3, inner.maxX, outer.maxX, inner.minZ, inner.maxZ);
  ring.instanceMatrix.needsUpdate = true;
}

/** A rectangle grown outward by a margin, stopping at the floor's edge. */
function grown(rect: FloorRect, margin: number): FloorRect {
  return {
    minX: Math.max(0, rect.minX - margin),
    maxX: Math.min(ARENA_WIDTH, rect.maxX + margin),
    minZ: Math.max(0, rect.minZ - margin),
    maxZ: Math.min(ARENA_DEPTH, rect.maxZ + margin),
  };
}

/** Owns the floor markings of one match. */
export class SafeFloorView {
  private readonly group = new THREE.Group();
  private readonly hazard = createRing(HAZARD_COLOR, HAZARD_OPACITY, HAZARD_Y);
  private readonly warnBand = createRing(WARN_BAND_COLOR, WARN_BAND_OPACITY, WARN_BAND_Y);
  private readonly safeEdge = createRing(SAFE_EDGE_COLOR, 1, SAFE_EDGE_Y);
  private readonly warnEdge = createRing(WARN_EDGE_COLOR, 1, WARN_EDGE_Y);
  private readonly reduceMotion: () => boolean;
  private lastStep = -1;
  private lastWarned = false;

  constructor(scene: THREE.Scene, reduceMotion: () => boolean) {
    this.reduceMotion = reduceMotion;
    this.group.add(this.hazard, this.warnBand, this.safeEdge, this.warnEdge);
    scene.add(this.group);
  }

  /** Shows the floor as the rules have it; only relays it when something moved. */
  sync(rules: NoMansRules, tick: number): void {
    const warned = rules.warning !== null;
    if (rules.step !== this.lastStep || warned !== this.lastWarned) this.relay(rules);
    if (!warned) return;
    const pulse = this.reduceMotion() ? 0 : Math.sin(tick * WARN_PULSE_RATE) * WARN_PULSE_DEPTH;
    (this.warnBand.material as THREE.MeshBasicMaterial).opacity = WARN_BAND_OPACITY * (1 + pulse);
  }

  /** Releases geometry and materials. */
  dispose(): void {
    disposeTree(this.group);
    this.group.removeFromParent();
  }

  /** Lays every ring for the current floor and warning. */
  private relay(rules: NoMansRules): void {
    this.lastStep = rules.step;
    this.lastWarned = rules.warning !== null;
    const shrunk = rules.step > 0;
    this.hazard.visible = shrunk;
    this.safeEdge.visible = shrunk;
    if (shrunk) {
      layRing(this.hazard, WHOLE_FLOOR, rules.safe);
      layRing(this.safeEdge, grown(rules.safe, EDGE_WIDTH), rules.safe);
    }
    const warning = rules.warning;
    this.warnBand.visible = warning !== null;
    this.warnEdge.visible = warning !== null;
    if (warning !== null) {
      layRing(this.warnBand, rules.safe, warning);
      layRing(this.warnEdge, warning, shrink(warning, EDGE_WIDTH));
    }
  }
}

/** A rectangle pulled inward by a margin. */
function shrink(rect: FloorRect, margin: number): FloorRect {
  return {
    minX: rect.minX + margin,
    maxX: rect.maxX - margin,
    minZ: rect.minZ + margin,
    maxZ: rect.maxZ - margin,
  };
}

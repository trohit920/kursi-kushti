/**
 * Building blocks of a fighter model. A PartBuilder gathers the primitives of one rigid body part
 * and merges them into one toon mesh, one outline hull and one unlit mesh, so a part costs at most
 * three draw calls however detailed it is. Colours travel as vertex colours from the FighterVisual.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GeometryBuilder } from './toon';

const OUTLINE_COLOR = 0x17121f;
export const OUTLINE_THICKNESS = 0.024;
export const DARK_FEATURE_COLOR = 0x1d1420;
const FLASH_COLOR = 0xffe9c2;
export const SPHERE_WIDTH_SEGMENTS = 20;
export const SPHERE_HEIGHT_SEGMENTS = 14;
export const CAP_SEGMENTS = 4;
export const RADIAL_SEGMENTS = 12;
const HALF = 0.5;
const COLOR_ITEM_SIZE = 3;
const WHITE = 0xffffff;

/** Materials of one fighter; every colour lives on the vertices, so one rig has four materials. */
export interface RigMaterials {
  toon: THREE.MeshToonMaterial;
  /** Toon cloth seen from both sides, for capes. */
  cloth: THREE.MeshToonMaterial;
  outline: THREE.MeshBasicMaterial;
  unlit: THREE.MeshBasicMaterial;
}

/** Builds the materials of a fighter. */
export function createMaterials(gradientMap: THREE.Texture): RigMaterials {
  const toon = (side: THREE.Side): THREE.MeshToonMaterial =>
    new THREE.MeshToonMaterial({
      color: WHITE,
      gradientMap,
      emissive: FLASH_COLOR,
      emissiveIntensity: 0,
      vertexColors: true,
      side,
    });
  return {
    toon: toon(THREE.FrontSide),
    cloth: toon(THREE.DoubleSide),
    outline: new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide }),
    unlit: new THREE.MeshBasicMaterial({ color: WHITE, vertexColors: true }),
  };
}

/** Where a primitive sits inside its part. */
export interface Placement {
  position?: readonly [number, number, number];
  /** Euler angles in radians, in XYZ order. */
  rotation?: readonly [number, number, number];
  /** One factor for each axis. */
  scale?: readonly [number, number, number];
}

const scratchEuler = new THREE.Euler();
const scratchQuaternion = new THREE.Quaternion();
const scratchPosition = new THREE.Vector3();
const scratchScale = new THREE.Vector3();

/** Turns a placement into a transform matrix. */
function matrixOf(placement: Placement): THREE.Matrix4 {
  const [x, y, z] = placement.position ?? [0, 0, 0];
  const [rx, ry, rz] = placement.rotation ?? [0, 0, 0];
  const [sx, sy, sz] = placement.scale ?? [1, 1, 1];
  scratchQuaternion.setFromEuler(scratchEuler.set(rx, ry, rz));
  return new THREE.Matrix4().compose(
    scratchPosition.set(x, y, z),
    scratchQuaternion,
    scratchScale.set(sx, sy, sz),
  );
}

/** Paints a whole geometry one colour, as a vertex attribute. */
function paint(geometry: THREE.BufferGeometry, hex: number): void {
  const color = new THREE.Color(hex);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * COLOR_ITEM_SIZE);
  for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * COLOR_ITEM_SIZE);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, COLOR_ITEM_SIZE));
}

/** Raised when a part's primitives cannot be merged, which would mean mismatched geometry. */
export class PartMergeError extends Error {
  constructor() {
    super('Could not merge the primitives of a body part');
    this.name = 'PartMergeError';
  }
}

/** Merges geometries into one and releases the originals. */
function mergeAndRelease(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geometries);
  if (merged === null) throw new PartMergeError();
  for (const geometry of geometries) geometry.dispose();
  return merged;
}

/** Gathers the primitives of one rigid part, then merges them. */
export class PartBuilder {
  private readonly solid: THREE.BufferGeometry[] = [];
  private readonly hull: THREE.BufferGeometry[] = [];
  private readonly flat: THREE.BufferGeometry[] = [];

  /** Adds a lit primitive with an outline. */
  outlined(build: GeometryBuilder, color: number, placement: Placement = {}): this {
    const matrix = matrixOf(placement);
    const body = build(0).applyMatrix4(matrix);
    paint(body, color);
    this.solid.push(body);
    this.hull.push(build(OUTLINE_THICKNESS).applyMatrix4(matrix));
    return this;
  }

  /** Adds a lit primitive with no outline of its own. */
  lit(geometry: THREE.BufferGeometry, color: number, placement: Placement = {}): this {
    geometry.applyMatrix4(matrixOf(placement));
    paint(geometry, color);
    this.solid.push(geometry);
    return this;
  }

  /** Adds an unlit primitive with no outline, for facial features and screens. */
  unlit(geometry: THREE.BufferGeometry, color: number, placement: Placement = {}): this {
    geometry.applyMatrix4(matrixOf(placement));
    paint(geometry, color);
    this.flat.push(geometry);
    return this;
  }

  /** Merges everything added so far into meshes under a new group. */
  build(materials: RigMaterials): THREE.Group {
    const group = new THREE.Group();
    if (this.solid.length > 0) {
      group.add(new THREE.Mesh(mergeAndRelease(this.solid), materials.toon));
    }
    if (this.hull.length > 0) {
      group.add(new THREE.Mesh(mergeAndRelease(this.hull), materials.outline));
    }
    if (this.flat.length > 0) {
      group.add(new THREE.Mesh(mergeAndRelease(this.flat), materials.unlit));
    }
    return group;
  }
}

/** Geometry builder of a sphere, growing with the outline. */
export function sphereOf(radius: number): GeometryBuilder {
  return (extra) =>
    new THREE.SphereGeometry(radius + extra, SPHERE_WIDTH_SEGMENTS, SPHERE_HEIGHT_SEGMENTS);
}

/** Geometry builder of a vertical capsule centred on its origin; length is the straight section. */
export function capsuleOf(radius: number, length: number): GeometryBuilder {
  return (extra) =>
    new THREE.CapsuleGeometry(radius + extra, length, CAP_SEGMENTS, RADIAL_SEGMENTS);
}

/** Geometry builder of a box, growing with the outline. */
export function boxOf(width: number, height: number, depth: number): GeometryBuilder {
  return (extra) => new THREE.BoxGeometry(width + extra, height + extra, depth + extra);
}

/** Geometry builder of a cone or tapered cylinder along y. */
export function taperOf(top: number, bottom: number, height: number): GeometryBuilder {
  return (extra) =>
    new THREE.CylinderGeometry(top + extra, bottom + extra, height + extra, RADIAL_SEGMENTS);
}

/** Builds a bare capsule lying along x, for facial features; rotate it after placing. */
export function barGeometry(length: number, radius: number): THREE.BufferGeometry {
  const bar = new THREE.CapsuleGeometry(radius, length, CAP_SEGMENTS, RADIAL_SEGMENTS);
  return bar.rotateZ(Math.PI * HALF);
}

/** Builds a bare sphere, for facial features. */
export function dotGeometry(radius: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(radius, RADIAL_SEGMENTS, RADIAL_SEGMENTS);
}

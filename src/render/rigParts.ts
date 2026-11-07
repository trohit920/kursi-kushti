/**
 * Building blocks of a fighter model. A PartBuilder gathers the primitives of one rigid body part
 * and merges them into one lit mesh and one mesh of small features, so a part costs at most two draw
 * calls however detailed it is. Colours and finishes travel on the vertices from the FighterVisual.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createFigureMaterial, FINISH_ATTRIBUTE, type Finish, setFinish } from './figureMaterial';

export const DARK_FEATURE_COLOR = 0x1d1420;
export const SPHERE_WIDTH_SEGMENTS = 20;
export const SPHERE_HEIGHT_SEGMENTS = 14;
export const CAP_SEGMENTS = 4;
export const RADIAL_SEGMENTS = 12;
const HALF = 0.5;
const COLOR_ITEM_SIZE = 3;
/** Stands in for the colour of a surface painted vertex by vertex. */
const PREPARED_COLOR = -1;
/** Thread pattern tiles per scene unit, so a stitch is the same size on every part of a figure. */
const WEAVE_TILES_PER_UNIT = 5;

/** Builds a part's geometry. */
export type GeometryBuilder = () => THREE.BufferGeometry;

/** Materials of one fighter; every colour and surface lives on the vertices, so one rig has three. */
export interface RigMaterials {
  body: THREE.MeshStandardMaterial;
  /** Cloth seen from both sides, for capes. */
  cloth: THREE.MeshStandardMaterial;
  /** Small features that must read in any light: eyes, brows, mouths and screens. */
  features: THREE.MeshStandardMaterial;
  /** The colour that takes the skin finish, or null if nothing is skin. */
  skinColor: number | null;
}

/** Builds the materials of a figure; pass its skin colour so its skin gets a skin finish. */
export function createMaterials(skinColor: number | null = null): RigMaterials {
  return {
    body: createFigureMaterial(THREE.FrontSide, false),
    cloth: createFigureMaterial(THREE.DoubleSide, false),
    features: createFigureMaterial(THREE.FrontSide, true),
    skinColor,
  };
}

/** Where a primitive sits inside its part. */
export interface Placement {
  position?: readonly [number, number, number];
  /** Euler angles in radians, in XYZ order. */
  rotation?: readonly [number, number, number];
  /** One factor for each axis. */
  scale?: readonly [number, number, number];
  /** What this primitive is made of, if not the part's current finish. */
  finish?: Finish;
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

/** Spreads a primitive's texture coordinates so the weave lies at one size, whatever its shape. */
function fitWeave(geometry: THREE.BufferGeometry): void {
  const uv = geometry.getAttribute('uv');
  geometry.computeBoundingBox();
  const size = geometry.boundingBox?.getSize(new THREE.Vector3());
  if (uv === undefined || size === undefined) return;
  const around = Math.max(size.x, size.z) * Math.PI;
  const tilesAround = Math.max(1, Math.round(around * WEAVE_TILES_PER_UNIT));
  const tilesAlong = Math.max(1, size.y * WEAVE_TILES_PER_UNIT);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tilesAround, uv.getY(i) * tilesAlong);
}

/** Gathers the primitives of one rigid part, then merges them. */
export class PartBuilder {
  private readonly lits: THREE.BufferGeometry[] = [];
  private readonly flat: THREE.BufferGeometry[] = [];
  private readonly finishes: Finish[] = [];
  private readonly colors: number[] = [];
  private current: Finish;

  /** Starts a part made of a finish; cloth unless told otherwise, as most of a figure is. */
  constructor(finish: Finish = 'cloth') {
    this.current = finish;
  }

  /** Makes everything added from now on out of this finish. */
  useFinish(finish: Finish): this {
    this.current = finish;
    return this;
  }

  /** Adds a lit primitive from a builder. */
  solid(build: GeometryBuilder, color: number, placement: Placement = {}): this {
    return this.lit(build(), color, placement);
  }

  /** Adds a lit primitive. */
  lit(geometry: THREE.BufferGeometry, color: number, placement: Placement = {}): this {
    fitWeave(geometry);
    geometry.applyMatrix4(matrixOf(placement));
    paint(geometry, color);
    this.lits.push(geometry);
    this.finishes.push(placement.finish ?? this.current);
    this.colors.push(color);
    return this;
  }

  /** Adds a small feature that must read in any light: an eye, a brow or a screen. */
  unlit(geometry: THREE.BufferGeometry, color: number, placement: Placement = {}): this {
    geometry.applyMatrix4(matrixOf(placement));
    paint(geometry, color);
    setFinish(geometry, 'gloss');
    this.flat.push(geometry);
    return this;
  }

  /** Adds a lit surface that already carries its own colours and finishes on its vertices. */
  prepared(geometry: THREE.BufferGeometry): this {
    this.lits.push(geometry);
    this.finishes.push(this.current);
    this.colors.push(PREPARED_COLOR);
    return this;
  }

  /** Adds small features that already carry their own colours and finishes on their vertices. */
  preparedFeature(geometry: THREE.BufferGeometry): this {
    this.flat.push(geometry);
    return this;
  }

  /** Merges everything added so far into meshes under a new group. */
  build(materials: RigMaterials): THREE.Group {
    const group = new THREE.Group();
    if (this.lits.length > 0) {
      this.lits.forEach((geometry, index) => {
        if (geometry.hasAttribute(FINISH_ATTRIBUTE)) return;
        const isSkin = this.colors[index] === materials.skinColor;
        setFinish(geometry, isSkin ? 'skin' : (this.finishes[index] ?? this.current));
      });
      const mesh = new THREE.Mesh(mergeAndRelease(this.lits), materials.body);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    if (this.flat.length > 0) {
      group.add(new THREE.Mesh(mergeAndRelease(this.flat), materials.features));
    }
    return group;
  }
}

/** Geometry builder of a sphere, ready to place. */
export function sphereOf(radius: number): GeometryBuilder {
  return () => new THREE.SphereGeometry(radius, SPHERE_WIDTH_SEGMENTS, SPHERE_HEIGHT_SEGMENTS);
}

/** Geometry builder of a vertical capsule centred on its origin; length is the straight section. */
export function capsuleOf(radius: number, length: number): GeometryBuilder {
  return () => new THREE.CapsuleGeometry(radius, length, CAP_SEGMENTS, RADIAL_SEGMENTS);
}

/** Geometry builder of a box, ready to place. */
export function boxOf(width: number, height: number, depth: number): GeometryBuilder {
  return () => new THREE.BoxGeometry(width, height, depth);
}

/** Geometry builder of a cone or tapered cylinder along y. */
export function taperOf(top: number, bottom: number, height: number): GeometryBuilder {
  return () => new THREE.CylinderGeometry(top, bottom, height, RADIAL_SEGMENTS);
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

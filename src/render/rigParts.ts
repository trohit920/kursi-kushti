/**
 * Building blocks of a fighter model: its materials and the outlined primitives every body part
 * and facial feature is made from. Palette colours come from the plain FighterVisual.
 */

import * as THREE from 'three';
import type { FighterVisual } from '../core/types';
import { outlinedMesh } from './toon';

const OUTLINE_COLOR = 0x17121f;
export const OUTLINE_THICKNESS = 0.024;
const DARK_FEATURE_COLOR = 0x1d1420;
const EYE_WHITE_COLOR = 0xfbf6e9;
const MOUTH_COLOR = 0x5c1f2a;
const SPECTACLE_COLOR = 0x20202c;
const FLASH_COLOR = 0xffe9c2;
export const SPHERE_WIDTH_SEGMENTS = 24;
export const SPHERE_HEIGHT_SEGMENTS = 18;
export const CAP_SEGMENTS = 6;
export const RADIAL_SEGMENTS = 14;
const HALF = 0.5;

/** Materials of one fighter. */
export interface RigMaterials {
  skin: THREE.MeshToonMaterial;
  hair: THREE.MeshToonMaterial;
  shirt: THREE.MeshToonMaterial;
  vest: THREE.MeshToonMaterial;
  trousers: THREE.MeshToonMaterial;
  shoes: THREE.MeshToonMaterial;
  outline: THREE.MeshBasicMaterial;
  feature: THREE.MeshBasicMaterial;
  eyeWhite: THREE.MeshBasicMaterial;
  mouth: THREE.MeshBasicMaterial;
  spectacles: THREE.MeshBasicMaterial;
}

/** Builds every material of a fighter from its palette. */
export function createMaterials(visual: FighterVisual, gradientMap: THREE.Texture): RigMaterials {
  const toon = (color: number): THREE.MeshToonMaterial =>
    new THREE.MeshToonMaterial({ color, gradientMap, emissive: FLASH_COLOR, emissiveIntensity: 0 });
  const { palette } = visual;
  return {
    skin: toon(palette.skin),
    hair: toon(palette.hair),
    shirt: toon(palette.shirt),
    vest: toon(palette.vest),
    trousers: toon(palette.trousers),
    shoes: toon(palette.shoes),
    outline: new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide }),
    feature: new THREE.MeshBasicMaterial({ color: DARK_FEATURE_COLOR }),
    eyeWhite: new THREE.MeshBasicMaterial({ color: EYE_WHITE_COLOR }),
    mouth: new THREE.MeshBasicMaterial({ color: MOUTH_COLOR }),
    spectacles: new THREE.MeshBasicMaterial({ color: SPECTACLE_COLOR }),
  };
}

/** Builds an outlined sphere of the given radius. */
export function outlinedSphere(radius: number, materials: RigMaterials, material: THREE.Material) {
  return outlinedMesh(
    (extra) =>
      new THREE.SphereGeometry(radius + extra, SPHERE_WIDTH_SEGMENTS, SPHERE_HEIGHT_SEGMENTS),
    material,
    materials.outline,
    OUTLINE_THICKNESS,
  );
}

/** Builds an outlined vertical capsule centred on its origin; length is the straight section. */
export function outlinedCapsule(
  radius: number,
  length: number,
  materials: RigMaterials,
  material: THREE.Material,
) {
  return outlinedMesh(
    (extra) => new THREE.CapsuleGeometry(radius + extra, length, CAP_SEGMENTS, RADIAL_SEGMENTS),
    material,
    materials.outline,
    OUTLINE_THICKNESS,
  );
}

/** Builds an unlit capsule lying along x, used for facial features. */
export function featureBar(length: number, radius: number, material: THREE.Material): THREE.Mesh {
  const bar = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, length, CAP_SEGMENTS, RADIAL_SEGMENTS),
    material,
  );
  bar.rotation.z = Math.PI * HALF;
  return bar;
}

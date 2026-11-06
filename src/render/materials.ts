/**
 * The materials of the set and what never takes light: a maker of shared physically based surfaces,
 * flat overlays for everything gameplay needs bright (rings, zones, effects), soft see-through light
 * beams, and the release of a built object tree.
 */

import * as THREE from 'three';
import type { MapKind } from './proceduralMaps';
import type { QualityConfig } from './quality';
import { mapTextures, SHARED_TEXTURE_KEY } from './surfaceTextures';

/** What a set piece is made of. */
export type SurfaceFinish = 'paint' | 'wood' | 'fabric' | 'metal' | 'plaster' | 'earth' | 'rubber';

/** Makes a shared surface in a colour, from a painted map or a finish; the default is painted. */
export type SurfaceMaker = (
  color: number,
  look?: THREE.Texture | SurfaceFinish,
) => THREE.MeshStandardMaterial;

/** The material setting that says how many times per scene unit its detail map tiles. */
export const UV_PER_UNIT_KEY = 'uvPerUnit';

/** How a finish looks. */
interface FinishLook {
  roughness: number;
  metalness: number;
  /** The detail maps, if any, and how large they lie on a surface. */
  detail?: { kind: MapKind; tilesPerUnit: number; normalScale: number };
}

const FINISH_LOOKS: Readonly<Record<SurfaceFinish, FinishLook>> = {
  paint: { roughness: 0.64, metalness: 0 },
  rubber: { roughness: 0.82, metalness: 0 },
  metal: { roughness: 0.36, metalness: 0.85 },
  wood: {
    roughness: 1,
    metalness: 0,
    detail: { kind: 'wood', tilesPerUnit: 0.32, normalScale: 0.7 },
  },
  fabric: {
    roughness: 1,
    metalness: 0,
    detail: { kind: 'carpet', tilesPerUnit: 0.8, normalScale: 0.4 },
  },
  plaster: {
    roughness: 1,
    metalness: 0,
    detail: { kind: 'plaster', tilesPerUnit: 0.12, normalScale: 0.5 },
  },
  earth: {
    roughness: 1,
    metalness: 0,
    detail: { kind: 'earth', tilesPerUnit: 0.1, normalScale: 0.6 },
  },
};
const PAINTED_MAP_ROUGHNESS = 0.7;
/** Set pieces stand far back, so their detail maps stop here; only the floor takes a tier's full size. */
export const SET_PIECE_MAP_SIZE = 512;

/** A surface with procedural detail maps, tiled by world position when baked. */
export function detailedMaterial(
  color: number,
  kind: MapKind,
  tilesPerUnit: number,
  normalScale: number,
  quality: QualityConfig,
): THREE.MeshStandardMaterial {
  const textures = mapTextures(kind, quality.textureSize, quality.anisotropy);
  const material = new THREE.MeshStandardMaterial({
    color,
    ...textures,
    roughness: 1,
    metalness: 0,
    normalScale: new THREE.Vector2(normalScale, normalScale),
  });
  material.userData[UV_PER_UNIT_KEY] = tilesPerUnit;
  return material;
}

/** Builds a material from a finish. */
function finishedMaterial(
  color: number,
  finish: SurfaceFinish,
  quality: QualityConfig,
): THREE.MeshStandardMaterial {
  const { roughness, metalness, detail } = FINISH_LOOKS[finish];
  if (detail === undefined) return new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const smaller = { ...quality, textureSize: Math.min(quality.textureSize, SET_PIECE_MAP_SIZE) };
  return detailedMaterial(color, detail.kind, detail.tilesPerUnit, detail.normalScale, smaller);
}

/** Makes a build's shared surfaces, one per colour and look. */
export function surfaceMaker(quality: QualityConfig): SurfaceMaker {
  const made = new Map<string, THREE.MeshStandardMaterial>();
  return (color, look = 'paint') => {
    const key = `${color}:${typeof look === 'string' ? look : look.uuid}`;
    const known = made.get(key);
    if (known !== undefined) return known;
    const material =
      typeof look === 'string'
        ? finishedMaterial(color, look, quality)
        : new THREE.MeshStandardMaterial({ color, map: look, roughness: PAINTED_MAP_ROUGHNESS });
    made.set(key, material);
    return material;
  };
}

/** A flat, unlit material that keeps its exact colour in any light, for what gameplay must read. */
export function overlayMaterial(
  parameters: THREE.MeshBasicMaterialParameters,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, ...parameters });
}

const BEAM_VERTEX = `
varying vec3 vBeamNormal;
varying vec3 vBeamView;
varying float vBeamAlong;
void main() {
  vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
  vBeamNormal = normalMatrix * normal;
  vBeamView = -viewPosition.xyz;
  vBeamAlong = uv.y;
  gl_Position = projectionMatrix * viewPosition;
}
`;
const BEAM_FRAGMENT = `
uniform vec3 beamColor;
uniform float beamOpacity;
varying vec3 vBeamNormal;
varying vec3 vBeamView;
varying float vBeamAlong;
void main() {
  float facing = abs(dot(normalize(vBeamNormal), normalize(vBeamView)));
  float soft = facing * facing;
  gl_FragColor = vec4(beamColor, beamOpacity * soft * vBeamAlong * vBeamAlong);
  #include <colorspace_fragment>
}
`;

/** A cone of light that is thickest at the lamp, fades to nothing toward the floor and has no edges. */
export function beamMaterial(color: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    uniforms: {
      beamColor: { value: new THREE.Color(color) },
      beamOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/** Releases a material and every texture it alone uses. */
function disposeMaterial(material: THREE.Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture && value.userData[SHARED_TEXTURE_KEY] !== true) {
      value.dispose();
    }
  }
  material.dispose();
}

/** Releases all geometries, materials and textures under an object. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.InstancedMesh) node.dispose();
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    const materials: THREE.Material[] = Array.isArray(node.material)
      ? node.material
      : [node.material];
    for (const material of materials) disposeMaterial(material);
  });
}

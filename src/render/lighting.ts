/**
 * How a scene is lit: renderer tone mapping, a rig of hemisphere fill, one shadow-casting key and a rim
 * from behind, a shadow camera fitted tightly to what can cast, and an image of the surroundings
 * prefiltered once into a reflection map. Each arena supplies these as data, so it keeps its own mood.
 */

import * as THREE from 'three';
import type { QualityConfig } from './quality';

/** A box in the scene. */
export interface ShadowBounds {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
}

/** Where a shadow camera's six sides sit, in the light's own axes. */
export interface ShadowFit {
  left: number;
  right: number;
  top: number;
  bottom: number;
  near: number;
  far: number;
}

/** A glowing rectangle in the surroundings that shiny things reflect. */
export interface EnvPanel {
  position: readonly [number, number, number];
  size: readonly [number, number];
  color: number;
  /** How bright, where 1 is plain white paint. */
  strength: number;
}

/** A simple image of the surroundings: a gradient dome and some light sources. */
export interface EnvStudio {
  zenith: number;
  horizon: number;
  nadir: number;
  panels: readonly EnvPanel[];
}

/** Haze that softens what stands far back, in scene units from the camera. */
export interface FogSpec {
  color: number;
  near: number;
  far: number;
}

/** A soft patch of light lying on the floor. */
export interface LightPool {
  x: number;
  z: number;
  radius: number;
  color: number;
  /** How strongly it adds to the floor, 0 to 1. */
  strength: number;
}

/** How a stage is lit. */
export interface StageLights {
  skyColor: number;
  groundColor: number;
  fill: number;
  keyColor: number;
  key: number;
  keyPosition: readonly [number, number, number];
  rimColor: number;
  rim: number;
  rimPosition: readonly [number, number, number];
  /** Reflection strength before the tier's share. */
  env: number;
  exposure: number;
  studio: EnvStudio;
}

/** How an arena is lit: a stage's lights, plus haze and pools of light on its floor. */
export interface ArenaLights extends StageLights {
  fog: FogSpec;
  pools?: readonly LightPool[];
}

/** What can cast a shadow in an arena: the floor's reach, up past a fighter jumping with a prop. */
export const ARENA_SHADOW_BOUNDS: ShadowBounds = { min: [-8.8, 0, -5.2], max: [8.8, 5, 5.2] };

const SHADOW_MARGIN = 0.3;
const MIN_SHADOW_NEAR = 0.1;
const LIGHT_DISTANCE = 30;
const KEY_SHADOW_BIAS = -0.0006;
const KEY_SHADOW_NORMAL_BIAS = 0.025;
const ENV_MAP_SIZE = 128;
const ENV_BLUR_SIGMA = 0.02;
const ENV_NEAR = 0.1;
const ENV_FAR = 120;
const ENV_DOME_RADIUS = 60;
const ENV_DOME_WIDTH_SEGMENTS = 16;
const ENV_DOME_HEIGHT_SEGMENTS = 12;
const COLOR_ITEM_SIZE = 3;

/** Fits a shadow camera around a box, for a light at a position aimed at the origin. */
export function fitShadowCamera(
  position: readonly [number, number, number],
  bounds: ShadowBounds,
): ShadowFit {
  const eye = new THREE.Vector3(...position);
  const view = new THREE.Matrix4().lookAt(eye, new THREE.Vector3(), THREE.Object3D.DEFAULT_UP);
  view.setPosition(eye);
  view.invert();
  const fit: ShadowFit = {
    left: Number.POSITIVE_INFINITY,
    right: Number.NEGATIVE_INFINITY,
    top: Number.NEGATIVE_INFINITY,
    bottom: Number.POSITIVE_INFINITY,
    near: Number.POSITIVE_INFINITY,
    far: Number.NEGATIVE_INFINITY,
  };
  const corner = new THREE.Vector3();
  for (const x of [bounds.min[0], bounds.max[0]]) {
    for (const y of [bounds.min[1], bounds.max[1]]) {
      for (const z of [bounds.min[2], bounds.max[2]]) {
        corner.set(x, y, z).applyMatrix4(view);
        fit.left = Math.min(fit.left, corner.x);
        fit.right = Math.max(fit.right, corner.x);
        fit.bottom = Math.min(fit.bottom, corner.y);
        fit.top = Math.max(fit.top, corner.y);
        fit.near = Math.min(fit.near, -corner.z);
        fit.far = Math.max(fit.far, -corner.z);
      }
    }
  }
  return {
    left: fit.left - SHADOW_MARGIN,
    right: fit.right + SHADOW_MARGIN,
    top: fit.top + SHADOW_MARGIN,
    bottom: fit.bottom - SHADOW_MARGIN,
    near: Math.max(MIN_SHADOW_NEAR, fit.near - SHADOW_MARGIN),
    far: fit.far + SHADOW_MARGIN,
  };
}

/** Sets a renderer up for physically based light, with filmic tone mapping and sRGB output. */
export function prepareRenderer(renderer: THREE.WebGLRenderer, exposure: number): void {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

/** The lights of one stage in a scene; a tier changes their shadows without a rebuild. */
export class LightRig {
  readonly group = new THREE.Group();
  private readonly key: THREE.DirectionalLight;

  constructor(lights: StageLights, bounds: ShadowBounds) {
    this.group.add(new THREE.HemisphereLight(lights.skyColor, lights.groundColor, lights.fill));
    this.key = new THREE.DirectionalLight(lights.keyColor, lights.key);
    const direction = new THREE.Vector3(...lights.keyPosition).normalize();
    const away = direction.multiplyScalar(LIGHT_DISTANCE);
    this.key.position.copy(away);
    const shadowCamera = this.key.shadow.camera;
    Object.assign(shadowCamera, fitShadowCamera([away.x, away.y, away.z], bounds));
    shadowCamera.updateProjectionMatrix();
    this.key.shadow.bias = KEY_SHADOW_BIAS;
    this.key.shadow.normalBias = KEY_SHADOW_NORMAL_BIAS;
    const rim = new THREE.DirectionalLight(lights.rimColor, lights.rim);
    rim.position.set(...lights.rimPosition);
    this.group.add(this.key, rim);
  }

  /** Whether the key light casts a shadow just now. */
  isCasting(): boolean {
    return this.key.castShadow;
  }

  /** Turns the key light's shadow on or off without touching its map, to compile for another tier. */
  setShadowCasting(casting: boolean): void {
    this.key.castShadow = casting;
  }

  /** Sizes the key light's shadow for a tier, or turns it off; the map is rebuilt on its next use. */
  applyQuality(quality: QualityConfig): void {
    const { shadow } = this.key;
    this.key.castShadow = quality.shadowMapSize > 0;
    shadow.radius = quality.shadowRadius;
    if (quality.shadowMapSize === 0 || shadow.mapSize.x === quality.shadowMapSize) return;
    shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    shadow.map?.dispose();
    shadow.map = null;
  }

  /** Releases the shadow map. */
  dispose(): void {
    this.key.dispose();
    this.group.removeFromParent();
  }
}

/** Paints a dome's vertices from its gradient. */
function createDome(studio: EnvStudio): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(
    ENV_DOME_RADIUS,
    ENV_DOME_WIDTH_SEGMENTS,
    ENV_DOME_HEIGHT_SEGMENTS,
  );
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * COLOR_ITEM_SIZE);
  const zenith = new THREE.Color(studio.zenith);
  const horizon = new THREE.Color(studio.horizon);
  const nadir = new THREE.Color(studio.nadir);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const height = position.getY(i) / ENV_DOME_RADIUS;
    color.copy(horizon).lerp(height >= 0 ? zenith : nadir, Math.abs(height));
    colors.set([color.r, color.g, color.b], i * COLOR_ITEM_SIZE);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, COLOR_ITEM_SIZE));
  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }),
  );
}

/**
 * Prefilters the surroundings into a reflection map; call once per arena. The generator is the page's
 * own, whose programs last; beforeCleanup runs before the capture's own materials are let go.
 */
export function buildEnvironment(
  generator: THREE.PMREMGenerator,
  studio: EnvStudio,
  beforeCleanup: () => void = () => undefined,
): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  scene.add(createDome(studio));
  for (const panel of studio.panels) {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    material.color.setHex(panel.color).multiplyScalar(panel.strength);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...panel.size), material);
    mesh.position.set(...panel.position);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  }
  const target = generator.fromScene(scene, ENV_BLUR_SIGMA, ENV_NEAR, ENV_FAR, {
    size: ENV_MAP_SIZE,
  });
  beforeCleanup();
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    (node.material as THREE.Material).dispose();
  });
  return target;
}

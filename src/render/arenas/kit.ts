/**
 * What every arena is built from: the Arena contract the match view talks to, one assembly routine
 * that bakes static props and owns all disposal, and small placing helpers. Only flat things sit in
 * front of z = -3, so the fighting floor can grow in depth without moving a prop.
 */

import * as THREE from 'three';
import { paintedTexture, place, type ToonMaker } from '../arenaProps';
import { Crowd, type CrowdLayout } from '../crowd';
import { mergeStaticMeshes } from '../mergeStatic';
import { createToonGradient, disposeTree } from '../toon';

export const HALF = 0.5;

const GROUND_WIDTH = 90;
const GROUND_DEPTH = 50;
const GROUND_CENTER_Z = -8;
const MAT_WIDTH = 16;
const MAT_DEPTH = 3.4;
const MAT_Y = 0.008;
const MAT_EDGE_WIDTH = 0.16;
const MAT_EDGE_Y = 0.012;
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

/** The two lights every arena has. */
export interface ArenaLights {
  skyColor: number;
  groundColor: number;
  fill: number;
  keyColor: number;
  key: number;
  keyPosition: readonly [number, number, number];
}

/** What makes one arena different from another. */
export interface ArenaRecipe {
  skyStops: ReadonlyArray<readonly [number, string]>;
  lights: ArenaLights;
  /** Adds all the static props, which are then baked to one mesh per material. */
  dress(group: THREE.Group, toon: ToonMaker): void;
  /** Who is watching, or null for nobody. */
  crowd: CrowdLayout | null;
  /** Builds the moving prop, if the arena has one. */
  live?(): LiveProp;
}

/** Colours of the fighting floor. */
export interface FloorStyle {
  ground: THREE.Material;
  mat: number;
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

/** Makes the arena's shared toon materials, one per colour and map. */
function toonMaker(gradient: THREE.Texture): ToonMaker {
  const materials = new Map<string, THREE.MeshToonMaterial>();
  return (color, map) => {
    const key = `${color}:${map?.uuid ?? ''}`;
    const known = materials.get(key);
    if (known !== undefined) return known;
    const made = new THREE.MeshToonMaterial({ color, map: map ?? null, gradientMap: gradient });
    materials.set(key, made);
    return made;
  };
}

/** Adds the fill and key lights. */
function addLights(group: THREE.Group, lights: ArenaLights): void {
  group.add(new THREE.HemisphereLight(lights.skyColor, lights.groundColor, lights.fill));
  const key = new THREE.DirectionalLight(lights.keyColor, lights.key);
  key.position.set(...lights.keyPosition);
  group.add(key);
}

/** Builds an arena from its recipe and owns the release of everything in it. */
export function buildArena(recipe: ArenaRecipe): Arena {
  const gradient = createToonGradient();
  const toon = toonMaker(gradient);
  const group = new THREE.Group();
  recipe.dress(group, toon);
  mergeStaticMeshes(group);
  const crowd = recipe.crowd === null ? null : new Crowd(toon, recipe.crowd);
  if (crowd !== null) group.add(crowd.group);
  const live = recipe.live?.() ?? null;
  if (live !== null) group.add(live.object);
  addLights(group, recipe.lights);
  const background = createSky(recipe.skyStops);
  return {
    group,
    background,
    roar: (amount) => crowd?.roar(amount),
    update: (elapsedTicks, reduced) => {
      crowd?.update(elapsedTicks, reduced);
      live?.update(elapsedTicks, reduced);
    },
    dispose: () => {
      live?.dispose();
      disposeTree(group);
      gradient.dispose();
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

/** Adds the wide ground and the fighting mat with its two edges. */
export function addFightFloor(group: THREE.Group, toon: ToonMaker, style: FloorStyle): void {
  flatAt(group, style.ground, GROUND_WIDTH, GROUND_DEPTH, 0, 0, GROUND_CENTER_Z);
  flatAt(group, toon(style.mat), MAT_WIDTH, MAT_DEPTH, 0, MAT_Y, 0);
  const edges = [
    [-1, style.edgeBack],
    [1, style.edgeFront],
  ] as const;
  for (const [side, color] of edges) {
    flatAt(group, toon(color), MAT_WIDTH, MAT_EDGE_WIDTH, 0, MAT_EDGE_Y, side * MAT_DEPTH * HALF);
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

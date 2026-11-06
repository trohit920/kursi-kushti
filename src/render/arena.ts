/**
 * Builds the evening rally ground: an original stage with a comic banner, loudspeakers, striped
 * tents, bunting, bulbs and a faceless crowd. The palette is purple, teal, magenta and
 * marigold only, with no flags, symbols or real-world marks. Everything is generated in code.
 */

import * as THREE from 'three';
import {
  addBarrier,
  addBulbs,
  addBunting,
  addHills,
  addLoudspeakers,
  addTents,
  MAGENTA,
  MARIGOLD,
  POST_COLOR,
  PURPLE,
  paintedTexture,
  place,
  SPHERE_SEGMENTS,
  TEAL,
  type ToonMaker,
} from './arenaProps';
import { Crowd } from './crowd';
import { mergeStaticMeshes } from './mergeStatic';
import { addStageDressing } from './stageDressing';
import { createToonGradient, disposeTree } from './toon';

const SKY_STOPS: ReadonlyArray<[number, string]> = [
  [0, '#2a1650'],
  [0.42, '#6d2a86'],
  [0.68, '#d6487f'],
  [0.86, '#ffb054'],
  [1, '#ffd98a'],
];
const SKY_TEXTURE_HEIGHT = 256;
const SKY_TEXTURE_WIDTH = 4;

const GROUND_COLOR = 0x8d6b72;
const GROUND_WIDTH = 90;
const GROUND_DEPTH = 50;
const GROUND_CENTER_Z = -8;
const MAT_COLOR = 0xc79f7c;
const MAT_WIDTH = 16;
const MAT_DEPTH = 3.4;
const MAT_Y = 0.008;
const MAT_EDGE_WIDTH = 0.16;
const MAT_EDGE_Y = 0.012;

const STAGE_Z = -5.2;
const STAGE_WIDTH = 13;
const STAGE_HEIGHT = 1;
const STAGE_DEPTH = 3;
const STAGE_TOP_COLOR = 0x9c6a43;
const STAGE_TOP_THICKNESS = 0.12;
const SKIRT_STRIPES = 13;
const SKIRT_COLORS: readonly number[] = [PURPLE, TEAL];

const BANNER_Z = -6.5;
const BANNER_WIDTH = 9;
const BANNER_HEIGHT = 1.7;
const BANNER_Y = 3.1;
const BANNER_FRAME_POST_HEIGHT = 4.1;
const BANNER_FRAME_POST_RADIUS = 0.09;
const BANNER_TEXT = 'BLAH BLAH BLAH';
const BANNER_TEXTURE_WIDTH = 1024;
const BANNER_TEXTURE_HEIGHT = 194;
const BANNER_FONT = '900 118px Impact, "Arial Black", sans-serif';
const BANNER_BORDER_PX = 12;

const PODIUM_HEIGHT = 1;
const PODIUM_WIDTH = 0.9;
const PODIUM_DEPTH = 0.6;
const MIC_HEIGHT = 0.5;
const MIC_STALK_RADIUS = 0.022;
const MIC_HEAD_RADIUS = 0.07;

const HEMISPHERE_SKY = 0xffe6cf;
const HEMISPHERE_GROUND = 0x6a4a86;
const HEMISPHERE_INTENSITY = 2;
const SUN_COLOR = 0xffd9ad;
const SUN_INTENSITY = 2.3;
const SUN_POSITION: readonly [number, number, number] = [-5, 8, 9];

const HALF = 0.5;

/** The built arena and its background. */
export interface Arena {
  group: THREE.Group;
  background: THREE.Texture;
  crowd: Crowd;
  dispose(): void;
}

/** Paints the evening sky gradient. */
function createSky(): THREE.Texture {
  return paintedTexture(SKY_TEXTURE_WIDTH, SKY_TEXTURE_HEIGHT, (context) => {
    const gradient = context.createLinearGradient(0, 0, 0, SKY_TEXTURE_HEIGHT);
    for (const [stop, color] of SKY_STOPS) gradient.addColorStop(stop, color);
    context.fillStyle = gradient;
    context.fillRect(0, 0, SKY_TEXTURE_WIDTH, SKY_TEXTURE_HEIGHT);
  });
}

/** Adds the dusty ground and the fighting mat with its edges. */
function addGround(group: THREE.Group, toon: ToonMaker): void {
  const ground = place(
    group,
    new THREE.PlaneGeometry(GROUND_WIDTH, GROUND_DEPTH),
    toon(GROUND_COLOR),
    0,
    0,
    GROUND_CENTER_Z,
  );
  ground.rotation.x = -Math.PI * HALF;
  const mat = place(
    group,
    new THREE.PlaneGeometry(MAT_WIDTH, MAT_DEPTH),
    toon(MAT_COLOR),
    0,
    MAT_Y,
    0,
  );
  mat.rotation.x = -Math.PI * HALF;
  for (const [side, color] of [
    [1, MARIGOLD],
    [-1, MAGENTA],
  ] as const) {
    const edge = place(
      group,
      new THREE.PlaneGeometry(MAT_WIDTH, MAT_EDGE_WIDTH),
      toon(color),
      0,
      MAT_EDGE_Y,
      side * MAT_DEPTH * HALF,
    );
    edge.rotation.x = -Math.PI * HALF;
  }
}

/** Paints the comic banner: a border and generic words. */
function createBannerTexture(): THREE.Texture {
  return paintedTexture(BANNER_TEXTURE_WIDTH, BANNER_TEXTURE_HEIGHT, (context) => {
    const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
    context.fillStyle = hex(MARIGOLD);
    context.fillRect(0, 0, BANNER_TEXTURE_WIDTH, BANNER_TEXTURE_HEIGHT);
    context.fillStyle = hex(MAGENTA);
    context.fillRect(
      BANNER_BORDER_PX,
      BANNER_BORDER_PX,
      BANNER_TEXTURE_WIDTH - 2 * BANNER_BORDER_PX,
      BANNER_TEXTURE_HEIGHT - 2 * BANNER_BORDER_PX,
    );
    context.fillStyle = hex(MARIGOLD);
    context.font = BANNER_FONT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(BANNER_TEXT, BANNER_TEXTURE_WIDTH * HALF, BANNER_TEXTURE_HEIGHT * HALF);
  });
}

/** Adds the stage top and its striped skirt. */
function addStage(group: THREE.Group, toon: ToonMaker): void {
  place(
    group,
    new THREE.BoxGeometry(STAGE_WIDTH, STAGE_TOP_THICKNESS, STAGE_DEPTH),
    toon(STAGE_TOP_COLOR),
    0,
    STAGE_HEIGHT,
    STAGE_Z,
  );
  const stripeWidth = STAGE_WIDTH / SKIRT_STRIPES;
  const stripes = SKIRT_COLORS.map((color) => toon(color));
  for (let i = 0; i < SKIRT_STRIPES; i++) {
    const material = stripes[i % stripes.length];
    if (material === undefined) continue;
    place(
      group,
      new THREE.BoxGeometry(stripeWidth, STAGE_HEIGHT, STAGE_DEPTH),
      material,
      (i + HALF) * stripeWidth - STAGE_WIDTH * HALF,
      STAGE_HEIGHT * HALF,
      STAGE_Z,
    );
  }
}

/** Adds the podium with its microphone at the middle of the stage. */
function addPodium(group: THREE.Group, toon: ToonMaker): void {
  place(
    group,
    new THREE.BoxGeometry(PODIUM_WIDTH, PODIUM_HEIGHT, PODIUM_DEPTH),
    toon(PURPLE),
    0,
    STAGE_HEIGHT + PODIUM_HEIGHT * HALF,
    STAGE_Z,
  );
  const micBase = STAGE_HEIGHT + PODIUM_HEIGHT;
  place(
    group,
    new THREE.CylinderGeometry(MIC_STALK_RADIUS, MIC_STALK_RADIUS, MIC_HEIGHT),
    toon(POST_COLOR),
    0,
    micBase + MIC_HEIGHT * HALF,
    STAGE_Z,
  );
  place(
    group,
    new THREE.SphereGeometry(MIC_HEAD_RADIUS, SPHERE_SEGMENTS, SPHERE_SEGMENTS),
    toon(POST_COLOR),
    0,
    micBase + MIC_HEIGHT,
    STAGE_Z,
  );
}

/** Adds the comic banner on its frame behind the stage. */
function addBanner(group: THREE.Group, toon: ToonMaker): void {
  const banner = new THREE.MeshBasicMaterial({ map: createBannerTexture() });
  place(group, new THREE.PlaneGeometry(BANNER_WIDTH, BANNER_HEIGHT), banner, 0, BANNER_Y, BANNER_Z);
  for (const side of [1, -1]) {
    place(
      group,
      new THREE.CylinderGeometry(
        BANNER_FRAME_POST_RADIUS,
        BANNER_FRAME_POST_RADIUS,
        BANNER_FRAME_POST_HEIGHT,
      ),
      toon(POST_COLOR),
      side * BANNER_WIDTH * HALF,
      BANNER_FRAME_POST_HEIGHT * HALF,
      BANNER_Z,
    );
  }
}

/** Adds the soft evening fill light and a warm low sun. */
function addLights(group: THREE.Group): void {
  group.add(new THREE.HemisphereLight(HEMISPHERE_SKY, HEMISPHERE_GROUND, HEMISPHERE_INTENSITY));
  const sun = new THREE.DirectionalLight(SUN_COLOR, SUN_INTENSITY);
  sun.position.set(...SUN_POSITION);
  group.add(sun);
}

/** Builds the arena. */
export function createArena(): Arena {
  const gradient = createToonGradient();
  const materials = new Map<string, THREE.MeshToonMaterial>();
  const toon: ToonMaker = (color, map) => {
    const key = `${color}:${map?.uuid ?? ''}`;
    const known = materials.get(key);
    if (known !== undefined) return known;
    const made = new THREE.MeshToonMaterial({ color, map: map ?? null, gradientMap: gradient });
    materials.set(key, made);
    return made;
  };
  const group = new THREE.Group();
  addGround(group, toon);
  addStage(group, toon);
  addPodium(group, toon);
  addBanner(group, toon);
  addLoudspeakers(group, toon);
  addTents(group, toon);
  addBunting(group, toon);
  addBulbs(group);
  addBarrier(group, toon);
  addHills(group, toon);
  addStageDressing(group, toon);
  mergeStaticMeshes(group);
  const crowd = new Crowd(toon);
  group.add(crowd.group);
  addLights(group);
  const background = createSky();
  return {
    group,
    background,
    crowd,
    dispose(): void {
      disposeTree(group);
      gradient.dispose();
      background.dispose();
    },
  };
}

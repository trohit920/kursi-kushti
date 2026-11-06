/**
 * The Classic arena, the evening rally ground: an original stage with a comic banner, loudspeakers,
 * striped tents, bunting, bulbs and a faceless crowd. The palette is purple, teal, magenta and
 * marigold only, with no flags, symbols or real-world marks.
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
  NO_TINT,
  POST_COLOR,
  PURPLE,
  place,
  SPHERE_SEGMENTS,
  TEAL,
} from '../arenaProps';
import { DEFAULT_CROWD } from '../crowd';
import type { SurfaceMaker } from '../materials';
import { addStageDressing } from '../stageDressing';
import { type ArenaRecipe, createBannerTexture, HALF } from './kit';

const SKY_STOPS: ArenaRecipe['skyStops'] = [
  [0, '#2a1650'],
  [0.42, '#6d2a86'],
  [0.68, '#d6487f'],
  [0.86, '#ffb054'],
  [1, '#ffd98a'],
];

const GROUND_COLOR = 0x6a584c;
const MAT_COLOR = 0xc79f7c;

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

const PODIUM_HEIGHT = 1;
const PODIUM_WIDTH = 0.9;
const PODIUM_DEPTH = 0.6;
const MIC_HEIGHT = 0.5;
const MIC_STALK_RADIUS = 0.022;
const MIC_HEAD_RADIUS = 0.07;

/** Adds the stage top and its striped skirt. */
function addStage(group: THREE.Group, surface: SurfaceMaker): void {
  place(
    group,
    new THREE.BoxGeometry(STAGE_WIDTH, STAGE_TOP_THICKNESS, STAGE_DEPTH),
    surface(STAGE_TOP_COLOR, 'wood'),
    0,
    STAGE_HEIGHT,
    STAGE_Z,
  );
  const stripeWidth = STAGE_WIDTH / SKIRT_STRIPES;
  const stripes = SKIRT_COLORS.map((color) => surface(color, 'fabric'));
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
function addPodium(group: THREE.Group, surface: SurfaceMaker): void {
  place(
    group,
    new THREE.BoxGeometry(PODIUM_WIDTH, PODIUM_HEIGHT, PODIUM_DEPTH),
    surface(PURPLE, 'wood'),
    0,
    STAGE_HEIGHT + PODIUM_HEIGHT * HALF,
    STAGE_Z,
  );
  const micBase = STAGE_HEIGHT + PODIUM_HEIGHT;
  place(
    group,
    new THREE.CylinderGeometry(MIC_STALK_RADIUS, MIC_STALK_RADIUS, MIC_HEIGHT),
    surface(POST_COLOR),
    0,
    micBase + MIC_HEIGHT * HALF,
    STAGE_Z,
  );
  place(
    group,
    new THREE.SphereGeometry(MIC_HEAD_RADIUS, SPHERE_SEGMENTS, SPHERE_SEGMENTS),
    surface(POST_COLOR),
    0,
    micBase + MIC_HEIGHT,
    STAGE_Z,
  );
}

/** Adds the comic banner on its frame behind the stage. */
function addBanner(group: THREE.Group, surface: SurfaceMaker): void {
  const banner = surface(NO_TINT, createBannerTexture(MAGENTA, MARIGOLD));
  place(group, new THREE.PlaneGeometry(BANNER_WIDTH, BANNER_HEIGHT), banner, 0, BANNER_Y, BANNER_Z);
  for (const side of [1, -1]) {
    place(
      group,
      new THREE.CylinderGeometry(
        BANNER_FRAME_POST_RADIUS,
        BANNER_FRAME_POST_RADIUS,
        BANNER_FRAME_POST_HEIGHT,
      ),
      surface(POST_COLOR),
      side * BANNER_WIDTH * HALF,
      BANNER_FRAME_POST_HEIGHT * HALF,
      BANNER_Z,
    );
  }
}

/** The evening rally ground. */
export const RALLY_GROUND: ArenaRecipe = {
  floorLook: 'boards',
  skyStops: SKY_STOPS,
  lights: {
    skyColor: 0xa890c8,
    groundColor: 0x6e4a3e,
    fill: 0.9,
    keyColor: 0xffdab4,
    key: 3.1,
    keyPosition: [-7, 7.5, 7],
    rimColor: 0xff9a6a,
    rim: 2.2,
    rimPosition: [7, 4, -9],
    env: 0.7,
    exposure: 1,
    studio: {
      zenith: 0x2a1650,
      horizon: 0xff9c60,
      nadir: 0x3a2a30,
      panels: [
        { position: [0, 6, -20], size: [22, 4], color: 0xffdf9e, strength: 7 },
        { position: [-24, 10, 8], size: [8, 8], color: 0xffb070, strength: 5 },
        { position: [18, 16, 14], size: [10, 6], color: 0xf0b0ff, strength: 2 },
      ],
    },
    fog: { color: 0x6b3a6e, near: 30, far: 95 },
    pools: [
      { x: -3.4, z: -1.2, radius: 4.2, color: 0xffb46e, strength: 0.14 },
      { x: 3.4, z: 0.6, radius: 4.2, color: 0xffb46e, strength: 0.12 },
    ],
  },
  crowd: DEFAULT_CROWD,
  floor: (surface) => ({
    ground: surface(GROUND_COLOR, 'earth'),
    mat: MAT_COLOR,
    matRelief: 1,
    edgeBack: MAGENTA,
    edgeFront: MARIGOLD,
  }),
  dress: (group, surface) => {
    addStage(group, surface);
    addPodium(group, surface);
    addBanner(group, surface);
    addLoudspeakers(group, surface);
    addTents(group, surface);
    addBunting(group, surface);
    addBulbs(group);
    addBarrier(group, surface);
    addHills(group, surface);
    addStageDressing(group, surface);
  },
};

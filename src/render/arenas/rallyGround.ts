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
  POST_COLOR,
  PURPLE,
  place,
  SPHERE_SEGMENTS,
  TEAL,
  type ToonMaker,
} from '../arenaProps';
import { DEFAULT_CROWD } from '../crowd';
import { addStageDressing } from '../stageDressing';
import { type ArenaRecipe, addFightFloor, createBannerTexture, HALF } from './kit';

const SKY_STOPS: ArenaRecipe['skyStops'] = [
  [0, '#2a1650'],
  [0.42, '#6d2a86'],
  [0.68, '#d6487f'],
  [0.86, '#ffb054'],
  [1, '#ffd98a'],
];

const GROUND_COLOR = 0x8d6b72;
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
  const banner = new THREE.MeshBasicMaterial({ map: createBannerTexture(MAGENTA, MARIGOLD) });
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

/** The evening rally ground. */
export const RALLY_GROUND: ArenaRecipe = {
  skyStops: SKY_STOPS,
  lights: {
    skyColor: 0xffe6cf,
    groundColor: 0x6a4a86,
    fill: 2,
    keyColor: 0xffd9ad,
    key: 2.3,
    keyPosition: [-5, 8, 9],
  },
  crowd: DEFAULT_CROWD,
  dress: (group, toon) => {
    addFightFloor(group, toon, {
      ground: toon(GROUND_COLOR),
      mat: MAT_COLOR,
      edgeBack: MAGENTA,
      edgeFront: MARIGOLD,
    });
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
  },
};

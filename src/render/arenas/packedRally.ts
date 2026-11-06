/**
 * The Rally Rumble arena: a packed afternoon rally under a bright sky. Tiered stands rise behind a
 * padded rail, the crowd waves blank placards, and speaker towers flank it all. Placards stay blank
 * and the only words are the comic banner, so there is nothing a party could own.
 */

import * as THREE from 'three';
import { NO_TINT, place } from '../arenaProps';
import { type CrowdLayout, seatAt } from '../crowd';
import type { SurfaceMaker } from '../materials';
import { type ArenaRecipe, boxOn, createBannerTexture, flatAt, HALF, postOn } from './kit';

const SKY_STOPS: ArenaRecipe['skyStops'] = [
  [0, '#2a86d1'],
  [0.5, '#72c2ea'],
  [0.8, '#c8e8e4'],
  [1, '#ffeec2'],
];

const GROUND_COLOR = 0xd8b66e;
const MAT_COLOR = 0x35528f;
const MAT_EDGE_BACK = 0xfff0d0;
const MAT_EDGE_FRONT = 0xe34b5f;

const FRONT_Z = -4.2;
const ROW_DEPTH = 0.62;
const ROW_RISE = 0.42;
const ROWS = 7;
const PER_ROW = 64;

/** Mid-tone shirts, so the mass of people reads as a backdrop and the fighters stay in front of it. */
const SHIRTS: readonly number[] = [
  0x8f4a55, 0x3f6491, 0x9c8440, 0x5f4b86, 0x38807c, 0x8c5a78, 0x56626f,
];

const CROWD: CrowdLayout = {
  rows: ROWS,
  perRow: PER_ROW,
  frontZ: FRONT_Z,
  rowDepth: ROW_DEPTH,
  baseY: 0,
  rowRise: ROW_RISE,
  startX: -18.5,
  stepX: 0.56,
  shirts: SHIRTS,
  lowDetail: true,
};

const STAND_WIDTH = 50;
const STAND_COLORS: readonly number[] = [0x5a6878, 0x4d5a69];
const RAIL_Z = -3.25;
const RAIL_HEIGHT = 0.55;
const RAIL_DEPTH = 0.24;
const RAIL_COLOR = 0xb33a4f;
const RAIL_PAD_COLOR = 0xe8c64a;
const RAIL_PAD_FORWARD = 0.08;
const FOOT_PATH_COLOR = 0xc8a45c;
const FOOT_PATH_SIZE: readonly [number, number] = [90, 0.6];
const FOOT_PATH_Y = 0.004;
const FOOT_PATH_Z = -2.6;

const PLACARD_COLORS: readonly number[] = [0xdfd4b4, 0xcda344, 0x5ba0a6, 0xbf6a82];
const PLACARD_EVERY = 17;
const PLACARD_SIZE: readonly [number, number, number] = [0.72, 0.5, 0.04];
const PLACARD_LIFT = 1.45;
const STICK_RADIUS = 0.018;
const STICK_LENGTH = 0.55;
const STICK_COLOR = 0x5a4632;

const WALL_Z = -9;
const WALL_Y = 2.7;
const WALL_HEIGHT = 3.4;
const WALL_COLOR = 0x2c3e66;
const WALL_THICKNESS = 0.2;
const BANNER_WIDTH = 13;
const BANNER_HEIGHT = 2.46;
const BANNER_Y = 4.4;
const BANNER_Z = -8.86;
const BANNER_PAPER = 0xf2c13c;
const BANNER_INK = 0x2c3e66;
const HOARDING_XS: readonly number[] = [-16, -11, 11, 16];
const HOARDING_SIZE: readonly [number, number, number] = [4.2, 2.3, 0.1];
const HOARDING_COLORS: readonly number[] = [0xe34b5f, 0x38a7a8];
const HOARDING_LIFT = 0.5;

const TOWER_X = 10.6;
const TOWER_Z = -3.8;
const TOWER_LEG_SPREAD = 0.62;
const TOWER_LEG_RADIUS = 0.05;
const TOWER_HEIGHT = 7;
const TOWER_BRACES = 6;
const TOWER_BRACE_THICKNESS = 0.06;
/** The tower's legs stand this far behind its speakers. */
const TOWER_LEGS_BACK = 0.7;
const SPEAKER_BACK = 0.28;
const SPEAKER_CONE_FORWARD = 0.08;
const SPEAKER_CONE_SEGMENTS = 16;
const SPEAKER_CONE_TURN = 0.1;
const SPEAKER_SIZE: readonly [number, number, number] = [1.15, 0.9, 0.7];
const SPEAKER_STACK = 3;
const SPEAKER_BASE_Y = 3.1;
const SPEAKER_CONE_RADIUS = 0.3;
const STEEL_COLOR = 0x3a4450;
const SPEAKER_COLOR = 0x1d2229;
const CONE_COLOR = 0x6d7682;

const BALLOON_SPOTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-13.5, 8.6, -11, 0xe34b5f],
  [13.5, 9.1, -11, 0xf2c13c],
];
const BALLOON_RADIUS = 1.25;
const BALLOON_STRETCH = 1.25;
const SPHERE_DETAIL = 14;

/** Adds the rising stands and the padded rail in front of them. */
function addStands(group: THREE.Group, surface: SurfaceMaker): void {
  for (let row = 0; row < ROWS; row++) {
    boxOn(
      group,
      surface(STAND_COLORS[row % STAND_COLORS.length] ?? 0, 'plaster'),
      [STAND_WIDTH, row * ROW_RISE + ROW_RISE, ROW_DEPTH],
      0,
      0,
      FRONT_Z - row * ROW_DEPTH,
    );
  }
  boxOn(group, surface(RAIL_COLOR, 'rubber'), [STAND_WIDTH, RAIL_HEIGHT, RAIL_DEPTH], 0, 0, RAIL_Z);
  const pad = surface(RAIL_PAD_COLOR, 'rubber');
  boxOn(
    group,
    pad,
    [STAND_WIDTH, RAIL_HEIGHT * HALF, RAIL_DEPTH * HALF],
    0,
    0,
    RAIL_Z + RAIL_PAD_FORWARD,
  );
}

/** Raises a blank placard on a stick above every so many seats. */
function addPlacards(group: THREE.Group, surface: SurfaceMaker): void {
  const stick = surface(STICK_COLOR, 'wood');
  const seats = ROWS * PER_ROW;
  for (let seat = 0; seat < seats; seat += PLACARD_EVERY) {
    const spot = seatAt(seat, CROWD);
    const y = spot.y + PLACARD_LIFT;
    const color = PLACARD_COLORS[seat % PLACARD_COLORS.length] ?? 0;
    boxOn(group, surface(color), PLACARD_SIZE, spot.x, y, spot.z);
    postOn(group, stick, STICK_RADIUS, STICK_LENGTH, spot.x, y - STICK_LENGTH, spot.z);
  }
}

/** Adds the back wall, the comic banner and the blank hoardings. */
function addBackWall(group: THREE.Group, surface: SurfaceMaker): void {
  boxOn(
    group,
    surface(WALL_COLOR, 'plaster'),
    [STAND_WIDTH, WALL_HEIGHT, WALL_THICKNESS],
    0,
    WALL_Y,
    WALL_Z,
  );
  const banner = surface(NO_TINT, createBannerTexture(BANNER_PAPER, BANNER_INK));
  place(group, new THREE.PlaneGeometry(BANNER_WIDTH, BANNER_HEIGHT), banner, 0, BANNER_Y, BANNER_Z);
  HOARDING_XS.forEach((x, index) => {
    const color = HOARDING_COLORS[index % HOARDING_COLORS.length] ?? 0;
    boxOn(group, surface(color), HOARDING_SIZE, x, WALL_Y + HOARDING_LIFT, BANNER_Z);
  });
}

/** Adds one steel tower with a stack of speakers, on one side of the rail. */
function addTower(group: THREE.Group, surface: SurfaceMaker, side: number): void {
  const steel = surface(STEEL_COLOR, 'metal');
  const x = side * TOWER_X;
  for (const legX of [-TOWER_LEG_SPREAD, TOWER_LEG_SPREAD]) {
    for (const legZ of [-TOWER_LEG_SPREAD, TOWER_LEG_SPREAD]) {
      postOn(
        group,
        steel,
        TOWER_LEG_RADIUS,
        TOWER_HEIGHT,
        x + legX,
        0,
        TOWER_Z - TOWER_LEGS_BACK + legZ,
      );
    }
  }
  for (let i = 1; i <= TOWER_BRACES; i++) {
    const y = (i * TOWER_HEIGHT) / TOWER_BRACES;
    boxOn(
      group,
      steel,
      [TOWER_LEG_SPREAD * 2, TOWER_BRACE_THICKNESS, TOWER_BRACE_THICKNESS],
      x,
      y,
      TOWER_Z - TOWER_LEGS_BACK + TOWER_LEG_SPREAD,
    );
  }
  for (let i = 0; i < SPEAKER_STACK; i++) {
    const y = SPEAKER_BASE_Y + i * SPEAKER_SIZE[1];
    boxOn(group, surface(SPEAKER_COLOR), SPEAKER_SIZE, x, y, TOWER_Z - SPEAKER_BACK);
    const cone = place(
      group,
      new THREE.CircleGeometry(SPEAKER_CONE_RADIUS, SPEAKER_CONE_SEGMENTS),
      surface(CONE_COLOR),
      x,
      y + SPEAKER_SIZE[1] * HALF,
      TOWER_Z + SPEAKER_CONE_FORWARD,
    );
    cone.rotation.y = -side * SPEAKER_CONE_TURN;
  }
}

/** Adds two tethered balloons, high and clear of the fighters. */
function addBalloons(group: THREE.Group, surface: SurfaceMaker): void {
  for (const [x, y, z, color] of BALLOON_SPOTS) {
    const balloon = place(
      group,
      new THREE.SphereGeometry(BALLOON_RADIUS, SPHERE_DETAIL, SPHERE_DETAIL),
      surface(color),
      x,
      y,
      z,
    );
    balloon.scale.y = BALLOON_STRETCH;
    postOn(group, surface(STICK_COLOR, 'wood'), STICK_RADIUS, y - BALLOON_RADIUS, x, 0, z);
  }
}

/** The packed afternoon rally. */
export const PACKED_RALLY: ArenaRecipe = {
  skyStops: SKY_STOPS,
  lights: {
    skyColor: 0xcfe6ff,
    groundColor: 0xb89a6a,
    fill: 1.25,
    keyColor: 0xfff3dc,
    key: 3.4,
    keyPosition: [5, 12, 6],
    rimColor: 0xfff9ee,
    rim: 1.1,
    rimPosition: [-6, 6, -9],
    env: 0.85,
    exposure: 0.88,
    studio: {
      zenith: 0x3f8ed8,
      horizon: 0xe8f3f2,
      nadir: 0xa98c5c,
      panels: [{ position: [14, 30, 10], size: [14, 14], color: 0xfff6e0, strength: 12 }],
    },
    fog: { color: 0xc7dfe8, near: 34, far: 130 },
  },
  crowd: CROWD,
  floor: (surface) => ({
    ground: surface(GROUND_COLOR, 'earth'),
    mat: MAT_COLOR,
    matLook: 'woven',
    matRelief: 0.8,
    edgeBack: MAT_EDGE_BACK,
    edgeFront: MAT_EDGE_FRONT,
  }),
  dress: (group, surface) => {
    flatAt(
      group,
      surface(FOOT_PATH_COLOR),
      FOOT_PATH_SIZE[0],
      FOOT_PATH_SIZE[1],
      0,
      FOOT_PATH_Y,
      FOOT_PATH_Z,
    );
    addStands(group, surface);
    addPlacards(group, surface);
    addBackWall(group, surface);
    addTower(group, surface, 1);
    addTower(group, surface, -1);
    addBalloons(group, surface);
  },
};

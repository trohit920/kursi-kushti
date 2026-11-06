/**
 * The TLC arena: a generic assembly hall in warm teak with navy benches, a plain high chair at the
 * top and papers all over the place. It copies no real chamber, in layout or in colour, and it has
 * no emblem and no words at all.
 */

import * as THREE from 'three';
import { place, SPHERE_SEGMENTS } from '../arenaProps';
import type { CrowdLayout } from '../crowd';
import type { SurfaceMaker } from '../materials';
import { type ArenaRecipe, boxOn, flatAt, HALF, postOn } from './kit';

const SKY_STOPS: ArenaRecipe['skyStops'] = [
  [0, '#2b1a10'],
  [1, '#5a3a22'],
];

const FLOOR_COLOR = 0x4d3136;
const MAT_COLOR = 0x2f4a8e;
const MAT_EDGE_COLOR = 0xe0b040;

const WALL_Z = -10.2;
const WALL_WIDTH = 130;
const WALL_HEIGHT = 16;
const WALL_COLOR = 0x5d3c20;
const WALL_THICKNESS = 0.2;
const RIB_FORWARD = 0.14;
const RAIL_SIZE_Y = 0.14;
const RAIL_SIZE_Z = 0.26;
const RAIL_FORWARD = 0.16;
const PANEL_FORWARD = 0.2;
const RIB_COLOR = 0x44291a;
const RIB_SIZE: readonly [number, number, number] = [0.3, 16, 0.2];
const RIB_STEP = 1.9;
const RIB_COUNT = 68;
const RAIL_HEIGHTS: readonly number[] = [1.6, 6.4];
const RAIL_COLOR = 0xb78a4a;

const LIGHT_PANEL_COLOR = 0xffe4ac;
const LIGHT_PANEL_SIZE: readonly [number, number, number] = [2.6, 1.3, 0.1];
const LIGHT_PANEL_Y = 7.1;
const LIGHT_PANEL_STEP = 3.8;
const LIGHT_PANEL_COUNT = 21;

const LAMP_COLOR = 0xfff0c8;
const LAMP_RADIUS = 0.34;
const LAMP_Y = 6.2;
const LAMP_ROD_LENGTH = 6;
const LAMP_ROD_RADIUS = 0.015;
const LAMP_XS: readonly number[] = [-15, -9, -3, 3, 9, 15];
const LAMP_Z = -6;
const LAMP_ROD_COLOR = 0x3a2a1a;

const ROWS = 4;
const FRONT_Z = -4.3;
const ROW_DEPTH = 1.2;
const ROW_RISE = 0.42;
const DESK_COLOR = 0x6f4a26;
const DESK_TOP_COLOR = 0xa8783e;
const CUSHION_COLOR = 0x2c4a86;
const BENCH_SEGMENT = 7.8;
const BENCH_GAP = 0.8;
const BENCH_SEGMENTS = 6;
const DESK_HEIGHT = 0.72;
const DESK_DEPTH = 0.32;
const BENCH_HEIGHT = 0.42;
const BENCH_DEPTH = 0.55;
const BENCH_BACK_HEIGHT = 1.42;
const BENCH_BACK_DEPTH = 0.12;
const BENCH_BACK_Z = 0.9;
const SEAT_BEHIND_DESK = 0.42;
const DESK_TOP_HEIGHT = 0.05;
const DESK_TOP_OVERHANG = 0.1;
/** The row's riser reaches back this far past its desk. */
const RISER_BACK = 0.3;
/** Crowd seats sit this far behind the desks. */
const CROWD_BEHIND_DESK = 0.4;
const MIC_COLOR = 0x222222;
const MIC_RADIUS = 0.012;
const MIC_HEIGHT = 0.26;
const MICS_PER_SEGMENT = 3;

const CROWD: CrowdLayout = {
  rows: ROWS,
  perRow: 34,
  frontZ: FRONT_Z - CROWD_BEHIND_DESK,
  rowDepth: ROW_DEPTH,
  baseY: 0.38,
  rowRise: ROW_RISE,
  startX: -18,
  stepX: 1.08,
  shirts: [0xd9d2bf, 0x9fa6ad, 0xb8ac8c, 0x7f8a93, 0xc7bda8],
  lowDetail: true,
};

const DAIS_Z = -9.15;
const DAIS_SIZE: readonly [number, number, number] = [7, 2.5, 1.7];
const DAIS_COLOR = 0x6b4522;
const CHAIR_Y = 2.5;
const CHAIR_BACK_SIZE: readonly [number, number, number] = [1.5, 3, 0.3];
const CHAIR_PANEL_SIZE: readonly [number, number, number] = [1.12, 2.1, 0.08];
const CHAIR_COLOR = 0x5b3a1c;
const CHAIR_PANEL_COLOR = 0x2c4a86;
const CHAIR_SEAT_SIZE: readonly [number, number, number] = [1.2, 0.7, 0.8];
const DAIS_DESK_SIZE: readonly [number, number, number] = [4.2, 0.82, 0.5];
const CHAIR_BACK_BEHIND = 0.4;
const CHAIR_PANEL_LIFT = 0.5;
const CHAIR_PANEL_BEHIND = 0.22;
const DAIS_DESK_FORWARD = 0.6;

const PAPER_COLOR = 0xf4efe0;
const PAPER_SIZE: readonly [number, number] = [0.36, 0.26];
const PAPER_COUNT = 22;
const PAPER_Y = 0.02;
const PAPER_BOUND_X = 8;
const PAPER_FRONT_Z = 4.3;
const PAPER_DEPTH = 8.6;
/** Prime steps scatter the papers with no random generator. */
const PAPER_PRIME_X = 37;
const PAPER_PRIME_Z = 23;
const PAPER_PRIME_TURN = 11;
const PAPER_BUCKETS = 101;

/** Adds the panelled wall, its rails and the warm light panels high up. */
function addWall(group: THREE.Group, surface: SurfaceMaker): void {
  boxOn(
    group,
    surface(WALL_COLOR, 'wood'),
    [WALL_WIDTH, WALL_HEIGHT, WALL_THICKNESS],
    0,
    0,
    WALL_Z,
  );
  const rib = surface(RIB_COLOR, 'wood');
  for (let i = 0; i < RIB_COUNT; i++) {
    boxOn(group, rib, RIB_SIZE, (i - (RIB_COUNT - 1) * HALF) * RIB_STEP, 0, WALL_Z + RIB_FORWARD);
  }
  const rail = surface(RAIL_COLOR, 'wood');
  for (const y of RAIL_HEIGHTS) {
    boxOn(group, rail, [WALL_WIDTH, RAIL_SIZE_Y, RAIL_SIZE_Z], 0, y, WALL_Z + RAIL_FORWARD);
  }
  const glow = new THREE.MeshBasicMaterial({ color: LIGHT_PANEL_COLOR });
  for (let i = 0; i < LIGHT_PANEL_COUNT; i++) {
    const x = (i - (LIGHT_PANEL_COUNT - 1) * HALF) * LIGHT_PANEL_STEP;
    boxOn(group, glow, LIGHT_PANEL_SIZE, x, LIGHT_PANEL_Y, WALL_Z + PANEL_FORWARD);
  }
}

/** Adds the hanging globe lamps. */
function addLamps(group: THREE.Group, surface: SurfaceMaker): void {
  const glow = new THREE.MeshBasicMaterial({ color: LAMP_COLOR });
  const rod = surface(LAMP_ROD_COLOR);
  for (const x of LAMP_XS) {
    place(
      group,
      new THREE.SphereGeometry(LAMP_RADIUS, SPHERE_SEGMENTS, SPHERE_SEGMENTS),
      glow,
      x,
      LAMP_Y,
      LAMP_Z,
    );
    postOn(group, rod, LAMP_ROD_RADIUS, LAMP_ROD_LENGTH, x, LAMP_Y, LAMP_Z);
  }
}

/** Adds one bench segment: a seat behind a desk with small microphones. */
function addBenchSegment(
  group: THREE.Group,
  surface: SurfaceMaker,
  x: number,
  z: number,
  y: number,
): void {
  const cushion = surface(CUSHION_COLOR, 'fabric');
  boxOn(group, cushion, [BENCH_SEGMENT, BENCH_HEIGHT, BENCH_DEPTH], x, y, z - SEAT_BEHIND_DESK);
  boxOn(
    group,
    cushion,
    [BENCH_SEGMENT, BENCH_BACK_HEIGHT, BENCH_BACK_DEPTH],
    x,
    y,
    z - BENCH_BACK_Z,
  );
  boxOn(group, surface(DESK_COLOR, 'wood'), [BENCH_SEGMENT, DESK_HEIGHT, DESK_DEPTH], x, y, z);
  boxOn(
    group,
    surface(DESK_TOP_COLOR, 'wood'),
    [BENCH_SEGMENT, DESK_TOP_HEIGHT, DESK_DEPTH + DESK_TOP_OVERHANG],
    x,
    y + DESK_HEIGHT,
    z,
  );
  const mic = surface(MIC_COLOR);
  for (let i = 0; i < MICS_PER_SEGMENT; i++) {
    const micX = x + (i - (MICS_PER_SEGMENT - 1) * HALF) * (BENCH_SEGMENT / MICS_PER_SEGMENT);
    postOn(group, mic, MIC_RADIUS, MIC_HEIGHT, micX, y + DESK_HEIGHT, z);
  }
}

/** Adds the rising rows of benches, with gaps for aisles. */
function addBenches(group: THREE.Group, surface: SurfaceMaker): void {
  for (let row = 0; row < ROWS; row++) {
    const z = FRONT_Z - row * ROW_DEPTH;
    const y = row * ROW_RISE;
    if (row > 0)
      boxOn(group, surface(DAIS_COLOR, 'wood'), [WALL_WIDTH, y, ROW_DEPTH], 0, 0, z - RISER_BACK);
    for (let i = 0; i < BENCH_SEGMENTS; i++) {
      const x = (i - (BENCH_SEGMENTS - 1) * HALF) * (BENCH_SEGMENT + BENCH_GAP);
      addBenchSegment(group, surface, x, z, y);
    }
  }
}

/** Adds the plain high chair on its dais: no crest, no canopy, no words. */
function addChair(group: THREE.Group, surface: SurfaceMaker): void {
  boxOn(group, surface(DAIS_COLOR, 'wood'), DAIS_SIZE, 0, 0, DAIS_Z);
  boxOn(
    group,
    surface(CHAIR_COLOR, 'wood'),
    CHAIR_BACK_SIZE,
    0,
    CHAIR_Y,
    DAIS_Z - CHAIR_BACK_BEHIND,
  );
  boxOn(
    group,
    surface(CHAIR_PANEL_COLOR, 'fabric'),
    CHAIR_PANEL_SIZE,
    0,
    CHAIR_Y + CHAIR_PANEL_LIFT,
    DAIS_Z - CHAIR_PANEL_BEHIND,
  );
  boxOn(group, surface(CHAIR_PANEL_COLOR, 'fabric'), CHAIR_SEAT_SIZE, 0, CHAIR_Y, DAIS_Z);
  boxOn(group, surface(DESK_COLOR, 'wood'), DAIS_DESK_SIZE, 0, CHAIR_Y, DAIS_Z + DAIS_DESK_FORWARD);
}

/** Drops papers on the floor; they lie flat, so they may sit on the fighting floor too. */
function addPapers(group: THREE.Group, surface: SurfaceMaker): void {
  const material = surface(PAPER_COLOR);
  for (let i = 0; i < PAPER_COUNT; i++) {
    const shareX = ((i * PAPER_PRIME_X) % PAPER_BUCKETS) / PAPER_BUCKETS;
    const shareZ = ((i * PAPER_PRIME_Z) % PAPER_BUCKETS) / PAPER_BUCKETS;
    const x = (shareX - HALF) * 2 * PAPER_BOUND_X;
    const z = PAPER_FRONT_Z - shareZ * PAPER_DEPTH;
    const sheet = flatAt(group, material, PAPER_SIZE[0], PAPER_SIZE[1], x, PAPER_Y, z);
    sheet.rotation.z = i * PAPER_PRIME_TURN;
  }
}

/** The assembly hall. */
export const ASSEMBLY_HALL: ArenaRecipe = {
  skyStops: SKY_STOPS,
  lights: {
    skyColor: 0xffe6c8,
    groundColor: 0x5a3a26,
    fill: 1.05,
    keyColor: 0xffe8cc,
    key: 2.7,
    keyPosition: [-3, 9, 6],
    rimColor: 0xffc98a,
    rim: 1.3,
    rimPosition: [6, 5, -9],
    env: 0.75,
    exposure: 1.05,
    studio: {
      zenith: 0x3a2413,
      horizon: 0x7a5230,
      nadir: 0x24160c,
      panels: [
        { position: [-8, 18, -8], size: [8, 5], color: 0xffe4ac, strength: 9 },
        { position: [8, 18, -8], size: [8, 5], color: 0xffe4ac, strength: 9 },
        { position: [0, 8, -22], size: [18, 2], color: 0xffd894, strength: 6 },
      ],
    },
    fog: { color: 0x3c2616, near: 30, far: 90 },
  },
  crowd: CROWD,
  floor: (surface) => ({
    ground: surface(FLOOR_COLOR, 'wood'),
    mat: MAT_COLOR,
    matLook: 'carpet',
    matRelief: 0.8,
    edgeBack: MAT_EDGE_COLOR,
    edgeFront: MAT_EDGE_COLOR,
  }),
  onFloor: addPapers,
  dress: (group, surface) => {
    addWall(group, surface);
    addLamps(group, surface);
    addBenches(group, surface);
    addChair(group, surface);
  },
};

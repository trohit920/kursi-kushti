/**
 * The No Man Standing arena: a rally caught by the monsoon. A dark sky, a sagging tarp over a soggy
 * stage, umbrellas in the crowd, puddles on the ground and rain falling past it all. Rain is one
 * line mesh driven by a pure clock, and it stops dead under reduced motion.
 */

import * as THREE from 'three';
import { addBulbs, NO_TINT, place } from '../arenaProps';
import { type CrowdLayout, seatAt } from '../crowd';
import type { SurfaceMaker } from '../materials';
import { type ArenaRecipe, boxOn, createBannerTexture, HALF, type LiveProp, postOn } from './kit';
import { RAIN_CEILING, rainDropHeight } from './rainMath';

const SKY_STOPS: ArenaRecipe['skyStops'] = [
  [0, '#141f2c'],
  [0.45, '#2a3d4e'],
  [0.78, '#51707d'],
  [1, '#8aa3a6'],
];

const GROUND_COLOR = 0x35302c;
const MAT_COLOR = 0x4f4840;
const MAT_EDGE_COLOR = 0xd8b13a;

const PUDDLE_COLOR = 0x8fb0c0;
const PUDDLE_OPACITY = 0.45;
const PUDDLE_ROUGHNESS = 0.04;
const PUDDLE_METALNESS = 0.55;
const PUDDLE_Y = 0.016;
const PUDDLE_SEGMENTS = 20;
/** Puddles as x, z and radii, in scene units; they are flat, so they may sit on the floor. */
const PUDDLES: ReadonlyArray<readonly [number, number, number, number]> = [
  [-5.6, -0.7, 0.95, 0.5],
  [3.4, 0.9, 1.25, 0.6],
  [6.7, -2.4, 0.7, 0.4],
  [-2.2, 3.1, 0.8, 0.45],
  [-6.4, 3.4, 1, 0.5],
  [5.6, 3.6, 1.2, 0.5],
  [1.5, -3.5, 1.6, 0.5],
  [-11.5, 5.5, 2, 0.9],
  [12, 6, 2.3, 1],
];

const STAGE_Z = -7;
const STAGE_SIZE: readonly [number, number, number] = [15, 0.9, 3.2];
const STAGE_COLOR = 0x3a4048;
const BANNER_WIDTH = 8;
const BANNER_HEIGHT = 1.52;
const BANNER_Y = 2.7;
const BANNER_Z = -8.1;
const BANNER_PAPER = 0xb9c4a6;
const BANNER_INK = 0x2b3a44;
/** The soggy banner hangs out of true. */
const BANNER_SAG_ROLL = -0.035;

const TARP_MAIN: TarpSpec = {
  width: 19,
  depth: 8,
  x: 0,
  y: 5,
  z: -7.6,
  sag: 1.1,
  color: 0x2d6fae,
};
const TARP_SIDES: readonly TarpSpec[] = [
  { width: 9, depth: 5, x: -16, y: 3.9, z: -6.2, sag: 0.8, color: 0x2f8f88 },
  { width: 9, depth: 5, x: 16, y: 3.9, z: -6.2, sag: 0.8, color: 0xc9a02f },
];
const TARP_SEGMENTS_X = 20;
const TARP_SEGMENTS_Z = 8;
const POLE_COLOR = 0xa98a58;
const POLE_RADIUS = 0.08;

const HILL_COLOR = 0x1a2b33;
const HILL_Z = -26;
const HILL_RADII: readonly number[] = [6, 8, 5, 9, 6.5, 7.5];
const HILL_STEP_X = 12;
const HILL_SEGMENTS_WIDE = 16;
const HILL_SEGMENTS_HIGH = 8;

const CROWD: CrowdLayout = {
  rows: 2,
  perRow: 38,
  frontZ: -4.3,
  rowDepth: 0.95,
  baseY: 0,
  rowRise: 0.1,
  startX: -19,
  stepX: 1.02,
  shirts: [0x4a5660, 0x5d5548, 0x3f4f5e, 0x60504f],
  lowDetail: true,
};
const SEATS = CROWD.rows * CROWD.perRow;
const UMBRELLA_RADIUS = 0.55;
const UMBRELLA_Y = 1.32;
const UMBRELLA_SPLIT_RADIAL = 8;
const UMBRELLA_SPLIT_ROWS = 3;
const STALK_RADIUS = 0.016;
const STALK_HEIGHT = 0.6;
const STALK_COLOR = 0x22282e;
/** How far below the dome the stalk starts. */
const STALK_DROP = 0.5;
const UMBRELLA_COLORS: readonly number[] = [0x1e2733, 0x9c3540, 0xc8a02f, 0x2e7f86, 0x31507a];

const RAIN_DROPS = 560;
const RAIN_COLOR = 0xd2e8f4;
const RAIN_OPACITY = 0.36;
const RAIN_LENGTH = 0.5;
const RAIN_SLANT = 0.08;
const RAIN_SPREAD_X = 42;
const RAIN_SPREAD_Z = 22;
const RAIN_FRONT_Z = 8;
const POINTS_PER_DROP = 2;
const COORDS_PER_POINT = 3;
/** Irrational steps scatter the drops evenly with no random generator. */
const SCATTER_X = 0.6180339;
const SCATTER_Z = 0.7548776;
const SCATTER_FALL = 0.5698402;

/** How one tarp hangs. */
interface TarpSpec {
  width: number;
  depth: number;
  x: number;
  y: number;
  z: number;
  sag: number;
  color: number;
}

/** Builds a sheet that sags between its edges like wet canvas on poles. */
function tarpGeometry(width: number, depth: number, sag: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(width, depth, TARP_SEGMENTS_X, TARP_SEGMENTS_Z);
  geometry.rotateX(-Math.PI * HALF);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const across = (2 * position.getX(i)) / width;
    const along = (2 * position.getZ(i)) / depth;
    const belly = (1 - across * across) * (1 - along * along);
    position.setY(i, -sag * belly);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Hangs a tarp on four poles. */
function addTarp(group: THREE.Group, surface: SurfaceMaker, spec: TarpSpec): void {
  const cloth = surface(spec.color, 'fabric');
  cloth.side = THREE.DoubleSide;
  place(group, tarpGeometry(spec.width, spec.depth, spec.sag), cloth, spec.x, spec.y, spec.z);
  const pole = surface(POLE_COLOR, 'metal');
  for (const sideX of [-1, 1]) {
    for (const sideZ of [-1, 1]) {
      postOn(
        group,
        pole,
        POLE_RADIUS,
        spec.y,
        spec.x + sideX * spec.width * HALF,
        0,
        spec.z + sideZ * spec.depth * HALF,
      );
    }
  }
}

/** Adds the puddles, which are shiny flat ovals on the ground. */
function addPuddles(group: THREE.Group): void {
  const material = new THREE.MeshStandardMaterial({
    color: PUDDLE_COLOR,
    transparent: true,
    opacity: PUDDLE_OPACITY,
    roughness: PUDDLE_ROUGHNESS,
    metalness: PUDDLE_METALNESS,
    depthWrite: false,
  });
  for (const [x, z, radiusX, radiusZ] of PUDDLES) {
    const puddle = place(
      group,
      new THREE.CircleGeometry(1, PUDDLE_SEGMENTS),
      material,
      x,
      PUDDLE_Y,
      z,
    );
    puddle.rotation.x = -Math.PI * HALF;
    puddle.scale.set(radiusX, radiusZ, 1);
  }
}

/** Adds the stage and its soggy banner. */
function addStage(group: THREE.Group, surface: SurfaceMaker): void {
  boxOn(group, surface(STAGE_COLOR, 'plaster'), STAGE_SIZE, 0, 0, STAGE_Z);
  const paper = surface(NO_TINT, createBannerTexture(BANNER_PAPER, BANNER_INK));
  const banner = place(
    group,
    new THREE.PlaneGeometry(BANNER_WIDTH, BANNER_HEIGHT),
    paper,
    0,
    BANNER_Y,
    BANNER_Z,
  );
  banner.rotation.z = BANNER_SAG_ROLL;
}

/** Gives every seat a dome umbrella on a thin stalk; the umbrellas stay put while people hop. */
function addUmbrellas(group: THREE.Group, surface: SurfaceMaker): void {
  const stalk = surface(STALK_COLOR);
  for (let seat = 0; seat < SEATS; seat++) {
    const spot = seatAt(seat, CROWD);
    const color = UMBRELLA_COLORS[seat % UMBRELLA_COLORS.length] ?? 0;
    const dome = surface(color);
    dome.side = THREE.DoubleSide;
    place(
      group,
      new THREE.SphereGeometry(
        UMBRELLA_RADIUS,
        UMBRELLA_SPLIT_RADIAL,
        UMBRELLA_SPLIT_ROWS,
        0,
        Math.PI * 2,
        0,
        Math.PI * HALF,
      ),
      dome,
      spot.x,
      spot.y + UMBRELLA_Y,
      spot.z,
    );
    postOn(
      group,
      stalk,
      STALK_RADIUS,
      STALK_HEIGHT,
      spot.x,
      spot.y + UMBRELLA_Y - STALK_DROP,
      spot.z,
    );
  }
}

/** Adds dark hills far behind the stage. */
function addHills(group: THREE.Group, surface: SurfaceMaker): void {
  const material = surface(HILL_COLOR);
  HILL_RADII.forEach((radius, index) => {
    const x = (index - (HILL_RADII.length - 1) * HALF) * HILL_STEP_X;
    place(
      group,
      new THREE.SphereGeometry(radius, HILL_SEGMENTS_WIDE, HILL_SEGMENTS_HIGH),
      material,
      x,
      0,
      HILL_Z,
    );
  });
}

/** The fractional part of a number. */
function fraction(value: number): number {
  return value - Math.floor(value);
}

/** Builds the rain: a line per drop whose heights are worked out afresh from the clock. */
function createRain(): LiveProp {
  const coords = new Float32Array(RAIN_DROPS * POINTS_PER_DROP * COORDS_PER_POINT);
  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(coords, COORDS_PER_POINT);
  geometry.setAttribute('position', attribute);
  const material = new THREE.LineBasicMaterial({
    color: RAIN_COLOR,
    transparent: true,
    opacity: RAIN_OPACITY,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  let clock = 0;
  let drawnStill = false;
  const layDrops = (): void => {
    for (let i = 0; i < RAIN_DROPS; i++) {
      const x = (fraction(i * SCATTER_X) - HALF) * RAIN_SPREAD_X;
      const z = RAIN_FRONT_Z - fraction(i * SCATTER_Z) * RAIN_SPREAD_Z;
      const y = rainDropHeight(fraction(i * SCATTER_FALL), clock);
      const start = i * POINTS_PER_DROP * COORDS_PER_POINT;
      coords.set([x, y, z, x + RAIN_SLANT, y + RAIN_LENGTH, z], start);
    }
    attribute.needsUpdate = true;
  };
  layDrops();
  return {
    object: lines,
    update: (elapsedTicks, reduced) => {
      if (reduced && drawnStill) return;
      drawnStill = reduced;
      if (!reduced) clock += elapsedTicks;
      layDrops();
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** The rained-on stage. */
export const MONSOON_STAGE: ArenaRecipe = {
  skyStops: SKY_STOPS,
  lights: {
    skyColor: 0x8ca4b8,
    groundColor: 0x2a3640,
    fill: 0.95,
    keyColor: 0xc4d9ee,
    key: 2.3,
    keyPosition: [3, RAIN_CEILING, 5],
    rimColor: 0x9ad0ff,
    rim: 2,
    rimPosition: [-6, 5, -9],
    env: 1.25,
    exposure: 1.05,
    studio: {
      zenith: 0x4a6478,
      horizon: 0x6f8f9c,
      nadir: 0x1c242a,
      panels: [
        { position: [0, 26, -30], size: [36, 2.4], color: 0xffe6b0, strength: 6 },
        { position: [-20, 34, -26], size: [7, 3], color: 0xffd080, strength: 4 },
        { position: [20, 34, -26], size: [7, 3], color: 0xffd080, strength: 4 },
      ],
    },
    fog: { color: 0x304652, near: 22, far: 70 },
  },
  crowd: CROWD,
  live: createRain,
  floor: (surface) => ({
    ground: surface(GROUND_COLOR, 'earth'),
    mat: MAT_COLOR,
    matLook: 'wet',
    matRelief: 0.9,
    edgeBack: MAT_EDGE_COLOR,
    edgeFront: MAT_EDGE_COLOR,
  }),
  onFloor: (group) => addPuddles(group),
  dress: (group, surface) => {
    addStage(group, surface);
    addTarp(group, surface, TARP_MAIN);
    for (const spec of TARP_SIDES) addTarp(group, surface, spec);
    addBulbs(group);
    addUmbrellas(group, surface);
    addHills(group, surface);
  },
};

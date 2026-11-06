/**
 * The No Man Standing arena: a rally caught by the monsoon. A dark sky, a sagging tarp over a soggy
 * stage, umbrellas in the crowd, puddles on the ground and rain falling past it all. Rain is one
 * line mesh driven by a pure clock, and it stops dead under reduced motion.
 */

import * as THREE from 'three';
import { addBulbs, place, type ToonMaker } from '../arenaProps';
import { type CrowdLayout, seatAt } from '../crowd';
import {
  type ArenaRecipe,
  addFightFloor,
  boxOn,
  createBannerTexture,
  HALF,
  type LiveProp,
  postOn,
} from './kit';
import { RAIN_CEILING, rainDropHeight } from './rainMath';

const SKY_STOPS: ArenaRecipe['skyStops'] = [
  [0, '#141f2c'],
  [0.45, '#2a3d4e'],
  [0.78, '#51707d'],
  [1, '#8aa3a6'],
];

const GROUND_COLOR = 0x4b3b31;
const MAT_COLOR = 0x7c6a54;
const MAT_EDGE_COLOR = 0xd8b13a;

const PUDDLE_COLOR = 0xa8cfe0;
const PUDDLE_OPACITY = 0.5;
const PUDDLE_Y = 0.016;
const PUDDLE_SEGMENTS = 20;
/** Puddles as x, z and radii, in scene units; they are flat, so they may sit on the floor. */
const PUDDLES: ReadonlyArray<readonly [number, number, number, number]> = [
  [-5.6, -0.7, 0.95, 0.34],
  [3.4, 0.9, 1.25, 0.38],
  [6.7, -1, 0.7, 0.24],
  [-2.2, 1.25, 0.6, 0.2],
  [-10.5, -2.6, 2, 0.5],
  [10.8, 1.8, 2.3, 0.6],
  [-12, 2.6, 2.4, 0.7],
  [1.5, -2.7, 1.6, 0.34],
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

const RAIN_DROPS = 420;
const RAIN_COLOR = 0xd2e8f4;
const RAIN_OPACITY = 0.36;
const RAIN_LENGTH = 0.5;
const RAIN_SLANT = 0.08;
const RAIN_SPREAD_X = 42;
const RAIN_SPREAD_Z = 15;
const RAIN_FRONT_Z = 5;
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
function addTarp(group: THREE.Group, toon: ToonMaker, spec: TarpSpec): void {
  const cloth = toon(spec.color);
  cloth.side = THREE.DoubleSide;
  place(group, tarpGeometry(spec.width, spec.depth, spec.sag), cloth, spec.x, spec.y, spec.z);
  const pole = toon(POLE_COLOR);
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
  const material = new THREE.MeshBasicMaterial({
    color: PUDDLE_COLOR,
    transparent: true,
    opacity: PUDDLE_OPACITY,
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
function addStage(group: THREE.Group, toon: ToonMaker): void {
  boxOn(group, toon(STAGE_COLOR), STAGE_SIZE, 0, 0, STAGE_Z);
  const paper = new THREE.MeshBasicMaterial({
    map: createBannerTexture(BANNER_PAPER, BANNER_INK),
  });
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
function addUmbrellas(group: THREE.Group, toon: ToonMaker): void {
  const stalk = toon(STALK_COLOR);
  for (let seat = 0; seat < SEATS; seat++) {
    const spot = seatAt(seat, CROWD);
    const color = UMBRELLA_COLORS[seat % UMBRELLA_COLORS.length] ?? 0;
    const dome = toon(color);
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
function addHills(group: THREE.Group, toon: ToonMaker): void {
  const material = toon(HILL_COLOR);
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
    skyColor: 0xdcefff,
    groundColor: 0x4b5660,
    fill: 2.3,
    keyColor: 0xeaf3ff,
    key: 2.2,
    keyPosition: [3, RAIN_CEILING, 9],
  },
  crowd: CROWD,
  live: createRain,
  dress: (group, toon) => {
    addFightFloor(group, toon, {
      ground: toon(GROUND_COLOR),
      mat: MAT_COLOR,
      edgeBack: MAT_EDGE_COLOR,
      edgeFront: MAT_EDGE_COLOR,
    });
    addPuddles(group);
    addStage(group, toon);
    addTarp(group, toon, TARP_MAIN);
    for (const spec of TARP_SIDES) addTarp(group, toon, spec);
    addBulbs(group);
    addUmbrellas(group, toon);
    addHills(group, toon);
  },
};

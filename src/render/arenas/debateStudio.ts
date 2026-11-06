/**
 * The Tournament arena: a dark television debate studio. Screens of wordless bar charts fill the
 * back wall, glowing desks sit either side, and coloured beams fall on a gridded floor. There are no
 * channel marks and no numbers, and the charts mean nothing at all, which is the joke.
 */

import * as THREE from 'three';
import { paintedTexture, place } from '../arenaProps';
import type { CrowdLayout } from '../crowd';
import { beamMaterial, type SurfaceMaker } from '../materials';
import {
  type ArenaRecipe,
  addBeam,
  boxOn,
  GROUND_DEPTH,
  GROUND_WIDTH,
  HALF,
  postOn,
  tiledTexture,
} from './kit';

const SKY_STOPS: ArenaRecipe['skyStops'] = [
  [0, '#060914'],
  [1, '#141b3c'],
];

const GRID_SIZE = 64;
const GRID_PER_UNIT = 0.5;
const GRID_FLOOR = '#141c40';
const GRID_LINE = '#2f4fa0';
const GRID_LINE_WIDTH = 2;
const MAT_COLOR = 0x18234f;
const EDGE_CYAN = 0x38e0f0;
const EDGE_PINK = 0xf048a8;

const WALL_Z = -10.5;
const WALL_SIZE: readonly [number, number, number] = [130, 18, 0.2];
const WALL_COLOR = 0x0a1024;

/** Screens as x, base y, width and height, in scene units. */
const SCREENS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 1.5, 8.4, 4.6],
  [-8.6, 2.1, 7.2, 3.8],
  [8.6, 2.1, 7.2, 3.8],
  [-16.2, 2.1, 6.6, 3.8],
  [16.2, 2.1, 6.6, 3.8],
];
const SCREEN_Z = -10.24;
const SCREEN_FRAME = 0.2;
const SCREEN_FRAME_COLOR = 0x2a3b78;
const SCREEN_FRAME_DEPTH = 0.08;
const SCREEN_FRAME_BACK = 0.06;
const CHART_GRID_LINE = 2;
const CHART_WIDTH = 320;
const CHART_HEIGHT = 180;
const CHART_BG = '#101a44';
const CHART_GRID = 'rgba(120, 160, 230, 0.28)';
const CHART_GRID_LINES = 4;
/** Bar heights of each chart as shares of its height, deliberately meaningless. */
const CHARTS: ReadonlyArray<readonly number[]> = [
  [0.62, 0.34, 0.81, 0.48, 0.71, 0.27],
  [0.3, 0.55, 0.42, 0.74],
  [0.78, 0.22, 0.5, 0.63, 0.36],
];
const BAR_COLORS: readonly string[] = ['#38c8d8', '#d84898', '#d8b838', '#8068d8'];
/** Bars as shares of a chart's slot, with the rest left as a gap. */
const BAR_WIDTH_SHARE = 0.62;

const DESK_Z = -5;
const DESK_X = 6.2;
const DESK_SIZE: readonly [number, number, number] = [3.8, 1, 1];
const DESK_COLOR = 0x28345f;
const DESK_TOP_COLOR = 0x8fa3d8;
const STRIP_SIZE: readonly [number, number, number] = [3.8, 0.07, 0.04];
const CHAIR_COLOR = 0x12182c;
const CHAIR_SIZE: readonly [number, number, number] = [0.72, 1.3, 0.14];
const CHAIR_XS: readonly number[] = [-0.9, 0.9];
const CHAIR_LIFT = 0.2;
const CHAIR_BEHIND = 1;
const DESK_TOP_HEIGHT = 0.05;
const STRIP_DROP = 0.2;
const STRIP_FORWARD = 0.02;

const HOST_DESK_Z = -7;
const HOST_RADIUS = 2.6;
const HOST_HEIGHT = 1;
const HOST_ARC = 2.4;
const HOST_SEGMENTS = 24;

const TRUSS_Y = 7.4;
const TRUSS_Z = -4.2;
const TRUSS_SIZE: readonly [number, number, number] = [30, 0.14, 0.14];
const TRUSS_COLOR = 0x39425e;
const LAMP_COLOR = 0x1f2536;
const LAMP_SIZE: readonly [number, number, number] = [0.32, 0.36, 0.32];
const BEAM_OPACITY = 0.3;
const BEAM_RADII: readonly [number, number] = [0.13, 1.25];
/** Beams end below the floor, so the floor cuts them in a clean oval. */
const BEAM_END_Y = -0.6;
/** Dims the charts so the screens stay behind the fighters. */
const CHART_TINT = 0x8c8c8c;
/** Lamp x and where its beam lands, in scene units, with its colour. */
const BEAMS: ReadonlyArray<readonly [number, number, number]> = [
  [-9.5, -5, 0x38e0f0],
  [-3.2, -2, 0xfff0d8],
  [3.2, 2, 0xfff0d8],
  [9.5, 5, 0xf048a8],
];

const CAMERA_XS: readonly number[] = [-10.8, 10.8];
const CAMERA_Z = -4.2;
const CAMERA_POST_HEIGHT = 1.2;
const CAMERA_BODY_SIZE: readonly [number, number, number] = [0.42, 0.42, 0.8];
const CAMERA_LENS_RADIUS = 0.13;
const CAMERA_COLOR = 0x20273e;
const LENS_COLOR = 0x0a0d18;
const CAMERA_POST_RADIUS = 0.07;
const LENS_LENGTH = 0.3;
const LENS_SEGMENTS = 12;
const LENS_FORWARD = 0.34;
/** Leaves the painted tile's colours untinted. */
const NO_TINT = 0xffffff;

const CROWD: CrowdLayout = {
  rows: 2,
  perRow: 50,
  frontZ: -8.4,
  rowDepth: 0.62,
  baseY: 0,
  rowRise: 0.36,
  startX: -21,
  stepX: 0.86,
  shirts: [0x232c52, 0x2c2748, 0x1f3550, 0x35284e],
  lowDetail: true,
};

/** Paints one wordless chart: a grid and some bars. */
function createChart(heights: readonly number[]): THREE.Texture {
  return paintedTexture(CHART_WIDTH, CHART_HEIGHT, (context) => {
    context.fillStyle = CHART_BG;
    context.fillRect(0, 0, CHART_WIDTH, CHART_HEIGHT);
    context.fillStyle = CHART_GRID;
    for (let i = 1; i <= CHART_GRID_LINES; i++) {
      context.fillRect(
        0,
        Math.round((i * CHART_HEIGHT) / (CHART_GRID_LINES + 1)),
        CHART_WIDTH,
        CHART_GRID_LINE,
      );
    }
    const slot = CHART_WIDTH / heights.length;
    const barWidth = slot * BAR_WIDTH_SHARE;
    heights.forEach((share, index) => {
      const height = share * CHART_HEIGHT;
      context.fillStyle = BAR_COLORS[index % BAR_COLORS.length] ?? CHART_BG;
      context.fillRect(
        index * slot + (slot - barWidth) * HALF,
        CHART_HEIGHT - height,
        barWidth,
        height,
      );
    });
  });
}

/** Adds the wall and the wall of screens. */
function addScreens(group: THREE.Group, surface: SurfaceMaker): void {
  boxOn(group, surface(WALL_COLOR), WALL_SIZE, 0, 0, WALL_Z);
  const charts = CHARTS.map(
    (heights) => new THREE.MeshBasicMaterial({ color: CHART_TINT, map: createChart(heights) }),
  );
  const frame = surface(SCREEN_FRAME_COLOR);
  SCREENS.forEach(([x, y, width, height], index) => {
    boxOn(
      group,
      frame,
      [width + SCREEN_FRAME, height + SCREEN_FRAME, SCREEN_FRAME_DEPTH],
      x,
      y - SCREEN_FRAME * HALF,
      SCREEN_Z - SCREEN_FRAME_BACK,
    );
    const chart = charts[index % charts.length];
    if (chart === undefined) return;
    place(group, new THREE.PlaneGeometry(width, height), chart, x, y + height * HALF, SCREEN_Z);
  });
}

/** Adds one guest desk with its glowing strip and two empty chairs. */
function addDesk(group: THREE.Group, surface: SurfaceMaker, side: number, glow: number): void {
  const x = side * DESK_X;
  boxOn(group, surface(DESK_COLOR), DESK_SIZE, x, 0, DESK_Z);
  boxOn(
    group,
    surface(DESK_TOP_COLOR),
    [DESK_SIZE[0], DESK_TOP_HEIGHT, DESK_SIZE[2]],
    x,
    DESK_SIZE[1],
    DESK_Z,
  );
  const strip = new THREE.MeshBasicMaterial({ color: glow });
  boxOn(
    group,
    strip,
    STRIP_SIZE,
    x,
    DESK_SIZE[1] - STRIP_DROP,
    DESK_Z + DESK_SIZE[2] * HALF + STRIP_FORWARD,
  );
  for (const chairX of CHAIR_XS) {
    boxOn(group, surface(CHAIR_COLOR), CHAIR_SIZE, x + chairX, CHAIR_LIFT, DESK_Z - CHAIR_BEHIND);
  }
}

/** Adds the curved host desk in the middle. */
function addHostDesk(group: THREE.Group, surface: SurfaceMaker): void {
  const curve = new THREE.CylinderGeometry(
    HOST_RADIUS,
    HOST_RADIUS,
    HOST_HEIGHT,
    HOST_SEGMENTS,
    1,
    false,
    -HOST_ARC * HALF,
    HOST_ARC,
  );
  place(group, curve, surface(DESK_COLOR), 0, HOST_HEIGHT * HALF, HOST_DESK_Z - HOST_RADIUS * HALF);
}

/** Adds the lighting truss with its lamps and beams. */
function addLighting(group: THREE.Group, surface: SurfaceMaker): void {
  boxOn(group, surface(TRUSS_COLOR, 'metal'), TRUSS_SIZE, 0, TRUSS_Y, TRUSS_Z);
  for (const [lampX, floorX, color] of BEAMS) {
    boxOn(group, surface(LAMP_COLOR), LAMP_SIZE, lampX, TRUSS_Y - LAMP_SIZE[1], TRUSS_Z);
    const beam = beamMaterial(color, BEAM_OPACITY);
    addBeam(group, beam, [lampX, TRUSS_Y, TRUSS_Z], [floorX, BEAM_END_Y, 0], BEAM_RADII);
  }
}

/** Adds a studio camera on a post either side, facing the floor, with no marks on it. */
function addCameras(group: THREE.Group, surface: SurfaceMaker): void {
  for (const x of CAMERA_XS) {
    postOn(
      group,
      surface(CAMERA_COLOR, 'metal'),
      CAMERA_POST_RADIUS,
      CAMERA_POST_HEIGHT,
      x,
      0,
      CAMERA_Z,
    );
    boxOn(group, surface(CAMERA_COLOR, 'metal'), CAMERA_BODY_SIZE, x, CAMERA_POST_HEIGHT, CAMERA_Z);
    const lens = place(
      group,
      new THREE.CylinderGeometry(
        CAMERA_LENS_RADIUS,
        CAMERA_LENS_RADIUS,
        LENS_LENGTH,
        LENS_SEGMENTS,
      ),
      surface(LENS_COLOR),
      x,
      CAMERA_POST_HEIGHT + CAMERA_BODY_SIZE[1] * HALF,
      CAMERA_Z + LENS_FORWARD,
    );
    lens.rotation.x = Math.PI * HALF;
  }
}

/** Paints one floor tile: a dark square with a thin bright line on two sides. */
function paintGrid(context: CanvasRenderingContext2D): void {
  context.fillStyle = GRID_FLOOR;
  context.fillRect(0, 0, GRID_SIZE, GRID_SIZE);
  context.fillStyle = GRID_LINE;
  context.fillRect(0, 0, GRID_SIZE, GRID_LINE_WIDTH);
  context.fillRect(0, 0, GRID_LINE_WIDTH, GRID_SIZE);
}

/** The debate studio. */
export const DEBATE_STUDIO: ArenaRecipe = {
  floorLook: 'panel',
  skyStops: SKY_STOPS,
  lights: {
    skyColor: 0x5a6ab0,
    groundColor: 0x10142c,
    fill: 0.75,
    keyColor: 0xe2eaff,
    key: 3.2,
    keyPosition: [2, 11, 5],
    rimColor: 0x66d8ff,
    rim: 3,
    rimPosition: [-9, 1.8, -9],
    env: 1,
    exposure: 1.05,
    studio: {
      zenith: 0x050814,
      horizon: 0x101a40,
      nadir: 0x05070f,
      panels: [
        { position: [-14, 18, 6], size: [6, 10], color: 0xcfe0ff, strength: 12 },
        { position: [14, 18, 6], size: [6, 10], color: 0xffc8ec, strength: 9 },
        { position: [0, 8, -24], size: [30, 5], color: 0x4a78ff, strength: 5 },
      ],
    },
    fog: { color: 0x0a0f24, near: 30, far: 85 },
    pools: [
      { x: -4.2, z: -0.8, radius: 3.6, color: 0x66c8ff, strength: 0.28 },
      { x: 4.2, z: -0.8, radius: 3.6, color: 0x8aa4ff, strength: 0.16 },
      { x: 0, z: 1.8, radius: 4, color: 0xe2eaff, strength: 0.16 },
    ],
  },
  crowd: CROWD,
  floor: (surface) => ({
    ground: surface(
      NO_TINT,
      tiledTexture(
        GRID_SIZE,
        GROUND_WIDTH * GRID_PER_UNIT,
        GROUND_DEPTH * GRID_PER_UNIT,
        paintGrid,
      ),
    ),
    mat: MAT_COLOR,
    matRelief: 0.15,
    edgeBack: EDGE_CYAN,
    edgeFront: EDGE_PINK,
  }),
  dress: (group, surface) => {
    addScreens(group, surface);
    addDesk(group, surface, -1, EDGE_CYAN);
    addDesk(group, surface, 1, EDGE_PINK);
    addHostDesk(group, surface);
    addLighting(group, surface);
    addCameras(group, surface);
  },
};

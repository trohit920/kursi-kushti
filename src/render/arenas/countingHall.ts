/**
 * The Last Man Standing arena: a cold fluorescent counting hall. Trestle tables hold plain steel
 * boxes and bundles of paper, clerks sit behind a low rail, and chalk tally boards fill the wall.
 * The tallies are bare strokes with no numbers or names, and nothing carries a commission's marks.
 */

import * as THREE from 'three';
import { paintedTexture, place } from '../arenaProps';
import type { CrowdLayout } from '../crowd';
import type { SurfaceMaker } from '../materials';
import {
  type ArenaRecipe,
  boxOn,
  GROUND_DEPTH,
  GROUND_WIDTH,
  HALF,
  postOn,
  tiledTexture,
} from './kit';

const SKY_STOPS: ArenaRecipe['skyStops'] = [
  [0, '#232d35'],
  [1, '#4a5a64'],
];

const TILE_LIGHT = '#aebbbd';
const TILE_DARK = '#94a3a7';
const TILE_TEXTURE_SIZE = 64;
const TILES_PER_UNIT = 0.67;
/** Leaves the painted tile's colours untinted. */
const NO_TINT = 0xffffff;
const MAT_COLOR = 0x35485a;
const TAPE_COLOR = 0xe6c13d;

const WALL_Z = -10;
const WALL_WIDTH = 130;
const WALL_HEIGHT = 16;
const WALL_COLOR = 0x71899a;
const WALL_THICKNESS = 0.2;
const WAINSCOT_THICKNESS = 0.1;
const WAINSCOT_FORWARD = 0.14;
const WAINSCOT_HEIGHT = 1.5;
const WAINSCOT_COLOR = 0x46606f;

const TUBE_COLOR = 0xeaf6ff;
const TUBE_SIZE: readonly [number, number, number] = [3.4, 0.09, 0.2];
const TUBE_Y = 6.7;
const TUBE_HOUSING_COLOR = 0x39474f;
const TUBE_STEP_X = 5.6;
const TUBE_COUNT = 8;
const TUBE_ZS: readonly number[] = [-5, -8];
/** How much bigger the housing is than the tube, and how far above it it sits. */
const HOUSING_EXTRA_X = 0.2;
const HOUSING_EXTRA_Z = 0.12;
const HOUSING_HEIGHT = 0.08;
const HOUSING_LIFT = 0.09;

const TABLE_ROWS: ReadonlyArray<{ z: number; lift: number }> = [
  { z: -4.7, lift: 0 },
  { z: -7.2, lift: 0.35 },
];
const TABLE_WIDTH = 3.1;
const TABLE_GAP = 0.3;
const TABLE_COUNT = 11;
const TABLE_HEIGHT = 0.82;
const TABLE_DEPTH = 1.1;
const TABLE_TOP = 0.08;
const CLOTH_COLOR = 0xb9a06e;
const SKIRT_COLOR = 0x8f7a50;
const SKIRT_DEPTH = 0.05;
const LEG_COLOR = 0x303a42;
const LEG_RADIUS = 0.04;
/** Legs stand this share of the table's width out from its middle. */
const LEG_SPREAD_SHARE = 0.42;
const BOX_COLOR = 0x8e9aa3;
const BOX_SIZE: readonly [number, number, number] = [0.62, 0.56, 0.48];
const LID_COLOR = 0x4d5962;
const LID_SIZE: readonly [number, number, number] = [0.66, 0.05, 0.52];
const SLOT_COLOR = 0x14191d;
const SLOT_SIZE: readonly [number, number, number] = [0.3, 0.012, 0.05];
const PAPER_COLOR = 0xe8e2cf;
const STRAP_COLOR = 0xa84848;
const BUNDLE_SIZE: readonly [number, number, number] = [0.5, 0.12, 0.34];
const BUNDLE_LAYERS = 4;
const STRAP_WIDTH = 0.05;
const STRAP_PROUD = 0.01;
const BOX_EVERY_TABLE = [-0.8, 0.8];

const RAIL_Z = -3.5;
const RAIL_HEIGHT = 1.05;
const RAIL_POST_STEP = 2.4;
const RAIL_POSTS = 30;
const RAIL_COLOR = 0x2c3841;
const RAIL_RADIUS = 0.035;
const RAIL_TOP_THICKNESS = 0.05;
const RAIL_MID_THICKNESS = 0.04;

const BOARD_XS: readonly number[] = [-14.4, -7.2, 0, 7.2, 14.4];
const BOARD_SIZE: readonly [number, number] = [6.2, 3.2];
const BOARD_Y = 3.9;
const BOARD_Z = -9.84;
const BOARD_FRAME_COLOR = 0x6b4a2a;
const BOARD_FRAME_EXTRA = 0.24;
const BOARD_FRAME_THICKNESS = 0.06;
const BOARD_FACE_FORWARD = 0.02;
/** Each board starts its tally pattern this many cells on, so the boards differ. */
const BOARD_SALT_STEP = 3;
const BOARD_TEXTURE_WIDTH = 512;
const BOARD_TEXTURE_HEIGHT = 264;
const BOARD_COLOR = '#23342f';
const CHALK_COLOR = 'rgba(232, 238, 226, 0.92)';
const TALLY_ROWS = 5;
const TALLY_COLUMNS = 8;
const TALLY_STROKES = 4;
const TALLY_GAP = 9;
const TALLY_HEIGHT = 30;
const TALLY_LINE = 4;
/** How far the slash reaches in from the top and bottom of the strokes. */
const TALLY_SLASH_INSET = 4;
const TALLY_LEAN = 2;
const TALLY_CELL_LEFT = 14;
const TALLY_CELL_TOP = 11;
/** Prime steps that leave some tallies part-way, so no two boards look filled by a machine. */
const TALLY_PRIME = 7;
const TALLY_BUCKETS = 5;

const CROWD: CrowdLayout = {
  rows: 1,
  perRow: 20,
  frontZ: -5.55,
  rowDepth: 1,
  baseY: 0.75,
  rowRise: 0,
  startX: -17.5,
  stepX: 1.85,
  shirts: [0xcfdce6, 0xe0d7bd, 0xa9c0cf, 0xb7b49a],
  lowDetail: true,
};

/** Draws one bundle of tally strokes, with the slash across when all four are there. */
function drawTally(context: CanvasRenderingContext2D, x: number, y: number, strokes: number): void {
  context.beginPath();
  for (let i = 0; i < Math.min(strokes, TALLY_STROKES); i++) {
    context.moveTo(x + i * TALLY_GAP, y);
    context.lineTo(x + i * TALLY_GAP - TALLY_LEAN, y + TALLY_HEIGHT);
  }
  if (strokes > TALLY_STROKES) {
    context.moveTo(x - TALLY_GAP * HALF, y + TALLY_HEIGHT - TALLY_SLASH_INSET);
    context.lineTo(x + TALLY_STROKES * TALLY_GAP - TALLY_LEAN, y + TALLY_SLASH_INSET);
  }
  context.stroke();
}

/** Paints a chalk board of bare tally marks: no numbers and no names. */
function createBoardTexture(salt: number): THREE.Texture {
  return paintedTexture(BOARD_TEXTURE_WIDTH, BOARD_TEXTURE_HEIGHT, (context) => {
    context.fillStyle = BOARD_COLOR;
    context.fillRect(0, 0, BOARD_TEXTURE_WIDTH, BOARD_TEXTURE_HEIGHT);
    context.strokeStyle = CHALK_COLOR;
    context.lineWidth = TALLY_LINE;
    const cellWidth = BOARD_TEXTURE_WIDTH / TALLY_COLUMNS;
    const cellHeight = BOARD_TEXTURE_HEIGHT / TALLY_ROWS;
    for (let row = 0; row < TALLY_ROWS; row++) {
      for (let column = 0; column < TALLY_COLUMNS; column++) {
        const cell = row * TALLY_COLUMNS + column + salt;
        const strokes = 1 + ((cell * TALLY_PRIME) % TALLY_BUCKETS);
        drawTally(
          context,
          column * cellWidth + TALLY_CELL_LEFT,
          row * cellHeight + TALLY_CELL_TOP,
          strokes,
        );
      }
    }
  });
}

/** Adds the wall, its darker lower half and the board row. */
function addWall(group: THREE.Group, surface: SurfaceMaker): void {
  boxOn(
    group,
    surface(WALL_COLOR, 'plaster'),
    [WALL_WIDTH, WALL_HEIGHT, WALL_THICKNESS],
    0,
    0,
    WALL_Z,
  );
  boxOn(
    group,
    surface(WAINSCOT_COLOR),
    [WALL_WIDTH, WAINSCOT_HEIGHT, WAINSCOT_THICKNESS],
    0,
    0,
    WALL_Z + WAINSCOT_FORWARD,
  );
  const frame = surface(BOARD_FRAME_COLOR, 'wood');
  BOARD_XS.forEach((x, index) => {
    const [width, height] = BOARD_SIZE;
    boxOn(
      group,
      frame,
      [width + BOARD_FRAME_EXTRA, height + BOARD_FRAME_EXTRA, BOARD_FRAME_THICKNESS],
      x,
      BOARD_Y - (height + BOARD_FRAME_EXTRA) * HALF,
      BOARD_Z - BOARD_FRAME_THICKNESS * HALF,
    );
    const material = new THREE.MeshBasicMaterial({
      map: createBoardTexture(index * BOARD_SALT_STEP),
    });
    place(
      group,
      new THREE.PlaneGeometry(width, height),
      material,
      x,
      BOARD_Y,
      BOARD_Z + BOARD_FACE_FORWARD,
    );
  });
}

/** Adds the hanging strip lights that give the room its flat cold light. */
function addTubes(group: THREE.Group, surface: SurfaceMaker): void {
  const glow = new THREE.MeshBasicMaterial({ color: TUBE_COLOR });
  const housing = surface(TUBE_HOUSING_COLOR);
  for (const z of TUBE_ZS) {
    for (let i = 0; i < TUBE_COUNT; i++) {
      const x = (i - (TUBE_COUNT - 1) * HALF) * TUBE_STEP_X;
      boxOn(
        group,
        housing,
        [TUBE_SIZE[0] + HOUSING_EXTRA_X, HOUSING_HEIGHT, TUBE_SIZE[2] + HOUSING_EXTRA_Z],
        x,
        TUBE_Y + HOUSING_LIFT,
        z,
      );
      boxOn(group, glow, TUBE_SIZE, x, TUBE_Y, z);
    }
  }
}

/** Adds one steel box with its lid and bare slot. */
function addSteelBox(
  group: THREE.Group,
  surface: SurfaceMaker,
  x: number,
  y: number,
  z: number,
): void {
  boxOn(group, surface(BOX_COLOR, 'metal'), BOX_SIZE, x, y, z);
  boxOn(group, surface(LID_COLOR, 'metal'), LID_SIZE, x, y + BOX_SIZE[1], z);
  boxOn(group, surface(SLOT_COLOR), SLOT_SIZE, x, y + BOX_SIZE[1] + LID_SIZE[1], z);
}

/** Adds a strapped stack of paper bundles. */
function addBundles(
  group: THREE.Group,
  surface: SurfaceMaker,
  x: number,
  y: number,
  z: number,
): void {
  for (let layer = 0; layer < BUNDLE_LAYERS; layer++) {
    boxOn(group, surface(PAPER_COLOR), BUNDLE_SIZE, x, y + layer * BUNDLE_SIZE[1], z);
  }
  const strapHeight = BUNDLE_LAYERS * BUNDLE_SIZE[1] + STRAP_PROUD;
  boxOn(
    group,
    surface(STRAP_COLOR),
    [STRAP_WIDTH, strapHeight, BUNDLE_SIZE[2] + STRAP_PROUD],
    x,
    y,
    z,
  );
}

/** Adds one table with its legs and what sits on it. */
function addTable(
  group: THREE.Group,
  surface: SurfaceMaker,
  index: number,
  z: number,
  lift: number,
): void {
  const x = (index - (TABLE_COUNT - 1) * HALF) * (TABLE_WIDTH + TABLE_GAP);
  const top = lift + TABLE_HEIGHT;
  boxOn(group, surface(CLOTH_COLOR, 'fabric'), [TABLE_WIDTH, TABLE_TOP, TABLE_DEPTH], x, top, z);
  const leg = surface(LEG_COLOR, 'metal');
  for (const side of [-1, 1]) {
    postOn(group, leg, LEG_RADIUS, top, x + side * TABLE_WIDTH * LEG_SPREAD_SHARE, 0, z);
  }
  if (lift === 0) {
    const frontZ = z + TABLE_DEPTH * HALF;
    boxOn(group, surface(SKIRT_COLOR, 'fabric'), [TABLE_WIDTH, top, SKIRT_DEPTH], x, 0, frontZ);
  }
  const tableTop = top + TABLE_TOP;
  const [first = 0, second = 0] = BOX_EVERY_TABLE;
  if (index % 2 === 0) {
    addSteelBox(group, surface, x + first, tableTop, z);
    addBundles(group, surface, x + second, tableTop, z);
  } else {
    addBundles(group, surface, x + first, tableTop, z);
    addSteelBox(group, surface, x + second, tableTop, z);
  }
}

/** Adds the low rail between the clerks and the fighting floor. */
function addRail(group: THREE.Group, surface: SurfaceMaker): void {
  const steel = surface(RAIL_COLOR, 'metal');
  boxOn(
    group,
    steel,
    [RAIL_POST_STEP * RAIL_POSTS, RAIL_TOP_THICKNESS, RAIL_TOP_THICKNESS],
    0,
    RAIL_HEIGHT,
    RAIL_Z,
  );
  boxOn(
    group,
    steel,
    [RAIL_POST_STEP * RAIL_POSTS, RAIL_MID_THICKNESS, RAIL_MID_THICKNESS],
    0,
    RAIL_HEIGHT * HALF,
    RAIL_Z,
  );
  for (let i = 0; i <= RAIL_POSTS; i++) {
    const x = (i - RAIL_POSTS * HALF) * RAIL_POST_STEP;
    postOn(group, steel, RAIL_RADIUS, RAIL_HEIGHT, x, 0, RAIL_Z);
  }
}

/** Paints one floor tile: two tones, split by a hairline. */
function paintTile(context: CanvasRenderingContext2D): void {
  const half = TILE_TEXTURE_SIZE * HALF;
  context.fillStyle = TILE_LIGHT;
  context.fillRect(0, 0, TILE_TEXTURE_SIZE, TILE_TEXTURE_SIZE);
  context.fillStyle = TILE_DARK;
  context.fillRect(0, 0, half, half);
  context.fillRect(half, half, half, half);
}

/** The cold counting hall. */
export const COUNTING_HALL: ArenaRecipe = {
  floorLook: 'lino',
  skyStops: SKY_STOPS,
  lights: {
    skyColor: 0xdff3ee,
    groundColor: 0x6d7c78,
    fill: 1.15,
    keyColor: 0xe8f7f2,
    key: 2.7,
    keyPosition: [-1.5, 11, 3.5],
    rimColor: 0xbfe2ea,
    rim: 1,
    rimPosition: [5, 5, -9],
    env: 0.55,
    exposure: 1,
    studio: {
      zenith: 0x56686c,
      horizon: 0x6c8084,
      nadir: 0x2c3438,
      panels: [
        { position: [-9, 20, -12], size: [14, 1.2], color: 0xeaffff, strength: 14 },
        { position: [9, 20, -12], size: [14, 1.2], color: 0xeaffff, strength: 14 },
        { position: [-9, 20, -3], size: [14, 1.2], color: 0xeaffff, strength: 14 },
        { position: [9, 20, -3], size: [14, 1.2], color: 0xeaffff, strength: 14 },
      ],
    },
    fog: { color: 0x4a5a60, near: 30, far: 90 },
  },
  crowd: CROWD,
  floor: (surface) => ({
    ground: surface(
      NO_TINT,
      tiledTexture(
        TILE_TEXTURE_SIZE,
        GROUND_WIDTH * TILES_PER_UNIT,
        GROUND_DEPTH * TILES_PER_UNIT,
        paintTile,
      ),
    ),
    mat: MAT_COLOR,
    matRelief: 0.7,
    edgeBack: TAPE_COLOR,
    edgeFront: TAPE_COLOR,
  }),
  dress: (group, surface) => {
    addWall(group, surface);
    addTubes(group, surface);
    for (const row of TABLE_ROWS) {
      for (let i = 0; i < TABLE_COUNT; i++) addTable(group, surface, i, row.z, row.lift);
    }
    addRail(group, surface);
  },
};

/**
 * The comic props of specials and supers: megaphone, floating charts, flying files, giant ribbon
 * scissors, clapperboard, notice board and silver spoon. Hand-held props extend from the fist along
 * the forearm (local -y), so the arm aims them. All are blank, with no words, symbols or flags.
 */

import * as THREE from 'three';
import type { MoveProp } from '../core/types';
import type { CostumeAnchors } from './costumes';
import { boxOf, capsuleOf, PartBuilder, type RigMaterials, sphereOf, taperOf } from './rigParts';

const HALF = 0.5;
const CIRCLE_SEGMENTS = 16;

/** One built prop: its group, and what moves with the progress of the attack. */
export interface BuiltMoveProp {
  group: THREE.Object3D;
  update?(progress: number): void;
}

const STEEL = 0xc9cdd6;
const DARK = 0x2a2c3a;
const RIBBON = 0xd6287f;
const BRASS = 0xc99a3c;
const BOARD_WOOD = 0x8a5a33;
const BOARD_FACE = 0xe2d5b4;
const PIN_RED = 0xc23a4a;
const PIN_BLUE = 0x3a6ac2;
const NOTE_PAPER = 0xbfb08a;

const MEGAPHONE_LENGTH = 0.86;
const MEGAPHONE_MOUTH = 0.34;
const MEGAPHONE_NECK = 0.09;
const THROAT_SHARE = 0.88;
const THROAT_GAP = 0.01;
const MEGAPHONE_RIM = 0.03;
const MEGAPHONE_RIM_COLOR = 0x6d7282;
const HANDLE_RADIUS = 0.04;
const HANDLE_LENGTH = 0.18;

/** Builds a big loudhailer pointing out along the forearm. */
function buildMegaphone(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  const y = -MEGAPHONE_LENGTH * HALF;
  part.outlined(taperOf(MEGAPHONE_NECK, MEGAPHONE_MOUTH, MEGAPHONE_LENGTH), STEEL, {
    position: [0, y, 0],
  });
  part.lit(new THREE.TorusGeometry(MEGAPHONE_MOUTH, MEGAPHONE_RIM), MEGAPHONE_RIM_COLOR, {
    position: [0, -MEGAPHONE_LENGTH, 0],
    rotation: [Math.PI * HALF, 0, 0],
  });
  part.unlit(new THREE.CircleGeometry(MEGAPHONE_MOUTH * THROAT_SHARE, CIRCLE_SEGMENTS), DARK, {
    position: [0, -MEGAPHONE_LENGTH - THROAT_GAP, 0],
    rotation: [Math.PI * HALF, 0, 0],
  });
  part.outlined(capsuleOf(HANDLE_RADIUS, HANDLE_LENGTH), DARK, {
    position: [0, -HANDLE_LENGTH, -MEGAPHONE_NECK * 2],
  });
  return part.build(materials);
}

const CHART_PANEL_COLOR = 0x1c2a44;
const CHART_BAR_COLORS: readonly number[] = [0x5bc4ff, 0xffbe2e, 0xd6287f, 0x9f7cff];
const CHART_PANEL_WIDTH = 0.74;
const CHART_PANEL_HEIGHT = 0.56;
const CHART_PANEL_THICK = 0.03;
const CHART_BAR_HEIGHTS: readonly number[] = [0.16, 0.3, 0.22, 0.42];
const CHART_BAR_WIDTH = 0.11;
const CHART_BAR_STEP = 0.15;
const CHART_BAR_FORWARD = 0.03;
/** Where the bars stand, as a share of the panel's half height below its centre. */
const CHART_BAR_FLOOR = 0.7;
/** Panel positions around the fighter's head and shoulders, in scene units. */
const CHART_SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [0.9, 2.15, 0.2],
  [-0.9, 2, 0.1],
  [0, 2.75, -0.15],
];
const CHART_BOB_RADIANS = 25;
const CHART_BOB_SIZE = 0.06;

/** Builds the panels of floating charts: bar charts with no labels, around the fighter. */
function buildCharts(materials: RigMaterials): BuiltMoveProp {
  const part = new PartBuilder();
  for (const [x, y, z] of CHART_SPOTS) {
    part.outlined(
      boxOf(CHART_PANEL_WIDTH, CHART_PANEL_HEIGHT, CHART_PANEL_THICK),
      CHART_PANEL_COLOR,
      {
        position: [x, y, z],
      },
    );
    CHART_BAR_HEIGHTS.forEach((height, index) => {
      part.unlit(
        new THREE.BoxGeometry(CHART_BAR_WIDTH, height, CHART_PANEL_THICK),
        CHART_BAR_COLORS[index] ?? STEEL,
        {
          position: [
            x + (index - (CHART_BAR_HEIGHTS.length - 1) * HALF) * CHART_BAR_STEP,
            y - CHART_PANEL_HEIGHT * HALF * CHART_BAR_FLOOR + height * HALF,
            z + CHART_BAR_FORWARD,
          ],
        },
      );
    });
  }
  const group = part.build(materials);
  return {
    group,
    update: (progress) => {
      group.position.y = Math.sin(progress * CHART_BOB_RADIANS) * CHART_BOB_SIZE;
    },
  };
}

const FLYING_FILE_COUNT = 14;
const FLYING_FILE_SIZE: readonly [number, number, number] = [0.36, 0.05, 0.26];
const FLYING_FILE_COLOR = 0xd9bf8a;
const FLY_START_Y = 1.2;
const FLY_REACH = 4.2;
const FLY_RISE = 1.7;
/** Share of the move before the files begin to fly, and the extra delay per file. */
const FLY_START_PROGRESS = 0.2;
const FLY_STAGGER = 0.022;
const FLY_DURATION = 0.42;
const FLY_SPREAD = 0.42;
const FLY_SPIN = 7;
const FLY_SEEDS_PRIME = 2.399;

/** Builds the fan of folders that fly out ahead of the fighter, one instanced draw call. */
function buildFlyingFiles(): BuiltMoveProp {
  const [width, height, depth] = FLYING_FILE_SIZE;
  const color = new THREE.Color(FLYING_FILE_COLOR);
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshBasicMaterial({ color }),
    FLYING_FILE_COUNT,
  );
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  return {
    group: mesh,
    update: (progress) => {
      for (let i = 0; i < FLYING_FILE_COUNT; i++) {
        const age = (progress - FLY_START_PROGRESS - i * FLY_STAGGER) / FLY_DURATION;
        const flight = Math.max(0, Math.min(1, age));
        const scatter = i * FLY_SEEDS_PRIME;
        dummy.position.set(
          Math.sin(scatter) * FLY_SPREAD * flight,
          FLY_START_Y + Math.sin(flight * Math.PI) * FLY_RISE * (HALF + (i % 3) * HALF) - flight,
          flight * FLY_REACH,
        );
        dummy.rotation.set(flight * FLY_SPIN + scatter, scatter, flight * FLY_SPIN * HALF);
        dummy.scale.setScalar(flight > 0 && flight < 1 ? 1 : 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

const SCISSOR_BLADE_LENGTH = 1.2;
const SCISSOR_BLADE_WIDTH = 0.13;
const SCISSOR_BLADE_SIDES = 4;
const SCISSOR_BLADE_FLATTEN = 0.3;
const RIBBON_ALONG_BLADE = 0.72;
const SCISSOR_OPEN = 0.3;
const SCISSOR_LOOP_RADIUS = 0.15;
const SCISSOR_LOOP_TUBE = 0.045;
const SCISSOR_LOOP_X = 0.17;
const SCISSOR_PIVOT_Y = -0.22;
const SCISSOR_PIVOT_RADIUS = 0.06;
const RIBBON_LENGTH = 1.1;
const RIBBON_WIDTH = 0.14;
const RIBBON_THICK = 0.015;
const RIBBON_TILT = 0.5;

/** Builds a pair of ceremonial ribbon-cutting scissors, far too big, trailing a bit of ribbon. */
function buildScissors(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  for (const side of [1, -1]) {
    part.outlined(
      (extra) =>
        new THREE.ConeGeometry(
          SCISSOR_BLADE_WIDTH + extra,
          SCISSOR_BLADE_LENGTH + extra,
          SCISSOR_BLADE_SIDES,
        ),
      STEEL,
      {
        position: [
          side * Math.sin(SCISSOR_OPEN) * SCISSOR_BLADE_LENGTH * HALF,
          SCISSOR_PIVOT_Y - Math.cos(SCISSOR_OPEN) * SCISSOR_BLADE_LENGTH * HALF,
          0,
        ],
        rotation: [Math.PI, 0, side * SCISSOR_OPEN],
        scale: [1, 1, SCISSOR_BLADE_FLATTEN],
      },
    );
    part.lit(new THREE.TorusGeometry(SCISSOR_LOOP_RADIUS, SCISSOR_LOOP_TUBE), BRASS, {
      position: [side * SCISSOR_LOOP_X, 0, 0],
    });
  }
  part.outlined(sphereOf(SCISSOR_PIVOT_RADIUS), BRASS, { position: [0, SCISSOR_PIVOT_Y, 0] });
  part.lit(new THREE.BoxGeometry(RIBBON_LENGTH, RIBBON_WIDTH, RIBBON_THICK), RIBBON, {
    position: [0, -SCISSOR_BLADE_LENGTH * RIBBON_ALONG_BLADE, 0],
    rotation: [0, 0, RIBBON_TILT],
  });
  return part.build(materials);
}

const CLAP_WIDTH = 1;
const CLAP_HEIGHT = 0.72;
const CLAP_THICK = 0.06;
const CLAP_STICK_HEIGHT = 0.16;
const CLAP_STICK_OPEN = 0.3;
const CLAP_STRIPES = 5;
const CLAP_STRIPE_WIDTH = 0.72;
const CLAP_STRIPE_HEIGHT = 0.92;
const CLAP_STRIPE_PROUD = 1.3;
const CLAP_FIELD_PROUD = 1.2;
const CLAP_OPEN_STICK_LIFT = 1.75;
const CLAP_BODY_COLOR = 0x2c2c38;
const CLAP_LIGHT_COLOR = 0xd8d4c8;
const CLAP_FIELD_COLOR = 0x8d8da0;
/** Blank fields on the slate: x, y from the slate's centre, width and height, in scene units. */
const CLAP_FIELDS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-0.22, 0.12, 0.42, 0.16],
  [0.26, 0.12, 0.3, 0.16],
  [0, -0.14, 0.86, 0.16],
];
const CLAP_SLATE_Y = -0.56;

/** Adds the diagonal stripes of one clapper stick. */
function addClapStripes(part: PartBuilder, y: number, rotation: number): void {
  const width = CLAP_WIDTH / CLAP_STRIPES;
  for (let i = 0; i < CLAP_STRIPES; i += 2) {
    const offset = (i + HALF) * width - CLAP_WIDTH * HALF;
    part.unlit(
      new THREE.BoxGeometry(
        width * CLAP_STRIPE_WIDTH,
        CLAP_STICK_HEIGHT * CLAP_STRIPE_HEIGHT,
        CLAP_THICK * CLAP_STRIPE_PROUD,
      ),
      CLAP_LIGHT_COLOR,
      { position: [offset, y - offset * Math.sin(rotation), 0], rotation: [0, 0, -rotation] },
    );
  }
}

/** Builds a giant film clapperboard, sticks at the far end; its slate is blank, with no writing. */
function buildClapperboard(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(boxOf(CLAP_WIDTH, CLAP_HEIGHT, CLAP_THICK), CLAP_BODY_COLOR, {
    position: [0, CLAP_SLATE_Y, 0],
  });
  for (const [x, y, width, height] of CLAP_FIELDS) {
    part.unlit(
      new THREE.BoxGeometry(width, height, CLAP_THICK * CLAP_FIELD_PROUD),
      CLAP_FIELD_COLOR,
      {
        position: [x, CLAP_SLATE_Y + y, 0],
      },
    );
  }
  const far = CLAP_SLATE_Y - CLAP_HEIGHT * HALF;
  const fixedY = far - CLAP_STICK_HEIGHT * HALF;
  part.outlined(boxOf(CLAP_WIDTH, CLAP_STICK_HEIGHT, CLAP_THICK), CLAP_BODY_COLOR, {
    position: [0, fixedY, 0],
  });
  addClapStripes(part, fixedY, 0);
  const openY = far - CLAP_STICK_HEIGHT * CLAP_OPEN_STICK_LIFT;
  part.outlined(boxOf(CLAP_WIDTH, CLAP_STICK_HEIGHT, CLAP_THICK), CLAP_BODY_COLOR, {
    position: [0, openY, 0],
    rotation: [0, 0, -CLAP_STICK_OPEN],
  });
  addClapStripes(part, openY, CLAP_STICK_OPEN);
  return part.build(materials);
}

const BOARD_WIDTH = 1.25;
const BOARD_HEIGHT = 0.86;
const BOARD_THICK = 0.08;
const BOARD_POLE_RADIUS = 0.05;
const BOARD_POLE_LENGTH = 0.46;
const BOARD_Y = -0.75;
const NOTE_SPOTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-0.32, 0.14, 0.34, 0.26],
  [0.28, 0.18, 0.3, 0.3],
  [-0.14, -0.2, 0.4, 0.22],
  [0.36, -0.18, 0.24, 0.2],
];
const NOTE_PIN_RADIUS = 0.03;
const NOTE_PIN_SEGMENTS = 6;
const NOTE_PIN_RISE = 0.38;
const NOTE_PIN_PROUD = 0.018;
const NOTE_PROUD = 0.008;
const BOARD_SKIN = 0.01;
const BOARD_FACE_GAP = 0.004;
const BOARD_FACE_SHARE = 0.86;

/** Adds one blank pinned paper to a face of a notice board. */
function addNote(
  part: PartBuilder,
  note: readonly [number, number, number, number],
  z: number,
  face: number,
  pin: number,
): void {
  const [x, y, width, height] = note;
  part.lit(new THREE.BoxGeometry(width, height, BOARD_SKIN), NOTE_PAPER, {
    position: [x, BOARD_Y + y, z + face * NOTE_PROUD],
  });
  part.unlit(new THREE.SphereGeometry(NOTE_PIN_RADIUS, NOTE_PIN_SEGMENTS, NOTE_PIN_SEGMENTS), pin, {
    position: [x, BOARD_Y + y + height * NOTE_PIN_RISE, z + face * NOTE_PIN_PROUD],
  });
}

/** Builds a college notice board on a pole, used as a hammer; the pinned papers are blank. */
function buildNoticeBoard(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(capsuleOf(BOARD_POLE_RADIUS, BOARD_POLE_LENGTH), BOARD_WOOD, {
    position: [0, -BOARD_POLE_LENGTH * HALF, 0],
  });
  part.outlined(boxOf(BOARD_WIDTH, BOARD_HEIGHT, BOARD_THICK), BOARD_WOOD, {
    position: [0, BOARD_Y, 0],
  });
  for (const face of [1, -1]) {
    const z = face * (BOARD_THICK * HALF + BOARD_FACE_GAP);
    part.lit(
      new THREE.BoxGeometry(
        BOARD_WIDTH * BOARD_FACE_SHARE,
        BOARD_HEIGHT * BOARD_FACE_SHARE,
        BOARD_SKIN,
      ),
      BOARD_FACE,
      { position: [0, BOARD_Y, z] },
    );
    NOTE_SPOTS.forEach((note, index) => {
      addNote(part, note, z, face, index % 2 === 0 ? PIN_RED : PIN_BLUE);
    });
  }
  return part.build(materials);
}

const SPOON_COLOR = 0xdcdde4;
const SPOON_BOWL_RADIUS = 0.28;
const SPOON_BOWL_SCALE: readonly [number, number, number] = [0.84, 1.25, 0.34];
const SPOON_HANDLE_RADIUS = 0.04;
const SPOON_HANDLE_LENGTH = 0.8;

/** Builds an oversized silver spoon. */
function buildSpoon(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(capsuleOf(SPOON_HANDLE_RADIUS, SPOON_HANDLE_LENGTH), SPOON_COLOR, {
    position: [0, -SPOON_HANDLE_LENGTH * HALF, 0],
  });
  part.outlined(sphereOf(SPOON_BOWL_RADIUS), SPOON_COLOR, {
    position: [0, -SPOON_HANDLE_LENGTH - SPOON_BOWL_RADIUS, 0],
    scale: SPOON_BOWL_SCALE,
  });
  return part.build(materials);
}

/** Builds a move's prop and fixes it to the part of the body that carries it. */
export function buildMoveProp(
  prop: MoveProp,
  anchors: CostumeAnchors,
  materials: RigMaterials,
): BuiltMoveProp {
  const inHand = (group: THREE.Group): BuiltMoveProp => {
    anchors.rightHand.add(group);
    return { group };
  };
  const onBody = (built: BuiltMoveProp): BuiltMoveProp => {
    anchors.root.add(built.group);
    return built;
  };
  switch (prop) {
    case 'megaphone':
      return inHand(buildMegaphone(materials));
    case 'floatingCharts':
      return onBody(buildCharts(materials));
    case 'flyingFiles':
      return onBody(buildFlyingFiles());
    case 'giantScissors':
      return inHand(buildScissors(materials));
    case 'clapperboard':
      return inHand(buildClapperboard(materials));
    case 'noticeBoard':
      return inHand(buildNoticeBoard(materials));
    case 'silverSpoon':
      return inHand(buildSpoon(materials));
  }
}

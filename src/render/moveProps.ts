/**
 * The comic props of specials and supers that need their own motion or sit on the body: megaphone,
 * floating charts, flying files, the bug swarm, giant ribbon scissors and the couch, plus the lookup of
 * every prop; plainer hand props are in handProps.ts. All are blank, with no words, symbols or flags.
 */

import * as THREE from 'three';
import type { MoveProp } from '../core/types';
import type { CostumeAnchors } from './costumes';
import {
  type BuiltMoveProp,
  buildBench,
  buildChair,
  buildCricketBat,
  buildGavel,
  buildLectern,
  buildPhotoBook,
  buildPressMic,
  buildRoadSign,
  buildToyVan,
  buildWalkingStick,
  buildWhiteboard,
} from './handProps';
import { buildBigCamera, buildLongScarf } from './handPropsMoving';
import { boxOf, capsuleOf, PartBuilder, type RigMaterials, sphereOf, taperOf } from './rigParts';

const HALF = 0.5;
const CIRCLE_SEGMENTS = 16;

const STEEL = 0xc9cdd6;
const DARK = 0x2a2c3a;
const RIBBON = 0xd6287f;
const BRASS = 0xc99a3c;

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

/** How one kind of small flyer looks: pledge papers or comic bugs. */
interface FlyerLook {
  count: number;
  size: readonly [number, number, number];
  color: number;
}

const FLYING_FILES: FlyerLook = { count: 14, size: [0.36, 0.05, 0.26], color: 0xd9bf8a };
const BUG_FLYERS: FlyerLook = { count: 22, size: [0.17, 0.09, 0.27], color: 0x3f2412 };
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

/** Builds a fan of small things that fly out ahead of the fighter, one instanced draw call. */
function buildFlyers(look: FlyerLook): BuiltMoveProp {
  const [width, height, depth] = look.size;
  const color = new THREE.Color(look.color);
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshBasicMaterial({ color }),
    look.count,
  );
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  return {
    group: mesh,
    update: (progress) => {
      for (let i = 0; i < look.count; i++) {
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
export function buildScissors(materials: RigMaterials): THREE.Group {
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

const COUCH_COLOR = 0x8a6a3c;
const COUCH_CUSHION_COLOR = 0xb08d58;
const COUCH_WIDTH = 2.1;
const COUCH_BACK_HEIGHT = 1.05;
const COUCH_THICK = 0.3;
const COUCH_SEAT_HEIGHT = 0.42;
const COUCH_SEAT_DEPTH = 0.74;
const COUCH_ARM_WIDTH = 0.26;
const COUCH_ARM_HEIGHT = 0.68;
const COUCH_BEHIND = -0.72;
const COUCH_CUSHIONS = 3;
const COUCH_CUSHION_GAP = 0.05;
const COUCH_CUSHION_HEIGHT = 0.14;

/** Builds a plain couch that appears behind the fighter, with empty cushions. */
function buildCouch(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(boxOf(COUCH_WIDTH, COUCH_BACK_HEIGHT, COUCH_THICK), COUCH_COLOR, {
    position: [0, COUCH_BACK_HEIGHT * HALF, COUCH_BEHIND],
  });
  const seatZ = COUCH_BEHIND + COUCH_SEAT_DEPTH * HALF;
  part.outlined(boxOf(COUCH_WIDTH, COUCH_SEAT_HEIGHT, COUCH_SEAT_DEPTH), COUCH_COLOR, {
    position: [0, COUCH_SEAT_HEIGHT * HALF, seatZ],
  });
  for (const side of [1, -1]) {
    part.outlined(boxOf(COUCH_ARM_WIDTH, COUCH_ARM_HEIGHT, COUCH_SEAT_DEPTH), COUCH_COLOR, {
      position: [side * (COUCH_WIDTH - COUCH_ARM_WIDTH) * HALF, COUCH_ARM_HEIGHT * HALF, seatZ],
    });
  }
  const span = COUCH_WIDTH - COUCH_ARM_WIDTH * 2;
  const cushion = span / COUCH_CUSHIONS;
  for (let i = 0; i < COUCH_CUSHIONS; i++) {
    part.lit(
      new THREE.BoxGeometry(cushion - COUCH_CUSHION_GAP, COUCH_CUSHION_HEIGHT, COUCH_SEAT_DEPTH),
      COUCH_CUSHION_COLOR,
      {
        position: [
          -span * HALF + cushion * (i + HALF),
          COUCH_SEAT_HEIGHT + COUCH_CUSHION_HEIGHT * HALF,
          seatZ,
        ],
      },
    );
  }
  return part.build(materials);
}

/** Builds a move's prop and fixes it to the part of the body that carries it. */
export function buildMoveProp(
  prop: MoveProp,
  anchors: CostumeAnchors,
  materials: RigMaterials,
): BuiltMoveProp {
  const inHand = (built: BuiltMoveProp): BuiltMoveProp => {
    anchors.rightHand.add(built.group);
    return built;
  };
  const held = (group: THREE.Group): BuiltMoveProp => inHand({ group });
  const onBody = (built: BuiltMoveProp): BuiltMoveProp => {
    anchors.root.add(built.group);
    return built;
  };
  switch (prop) {
    case 'megaphone':
      return held(buildMegaphone(materials));
    case 'floatingCharts':
      return onBody(buildCharts(materials));
    case 'flyingFiles':
      return onBody(buildFlyers(FLYING_FILES));
    case 'bugSwarm':
      return onBody(buildFlyers(BUG_FLYERS));
    case 'giantScissors':
      return held(buildScissors(materials));
    case 'couch':
      return onBody({ group: buildCouch(materials) });
    case 'walkingStick':
      return held(buildWalkingStick(materials));
    case 'roadSign':
      return held(buildRoadSign(materials));
    case 'whiteboard':
      return held(buildWhiteboard(materials));
    case 'toyVan':
      return held(buildToyVan(materials));
    case 'gavel':
      return held(buildGavel(materials));
    case 'bench':
      return held(buildBench(materials));
    case 'chair':
      return held(buildChair(materials));
    case 'pressMic':
      return held(buildPressMic(materials));
    case 'lectern':
      return held(buildLectern(materials));
    case 'cricketBat':
      return held(buildCricketBat(materials));
    case 'bigCamera':
      return inHand(buildBigCamera(materials));
    case 'photoBook':
      return held(buildPhotoBook(materials));
    case 'longScarf':
      return inHand(buildLongScarf(materials));
  }
}

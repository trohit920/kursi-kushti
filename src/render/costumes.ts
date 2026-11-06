/**
 * Costumes: the worn props that give each fighter a silhouette (cape, shawl, blazer, backpack, file
 * stack, laptop, belt tools), and the showing and hiding of the move props built in moveProps.ts.
 * Every prop is a neutral everyday object with no symbols, flags or text; static pieces merge into the
 * body parts they ride on.
 */

import * as THREE from 'three';
import type { FighterVisual, MoveProp, WornProp } from '../core/types';
import type { AnimationFrame, PropCue } from './animations';
import { CAPE_SHAPE, type ClothSheet, createCape, SHAWL_SHAPE } from './cloth';
import { addGarments, type BodySize } from './garments';
import { buildGavel } from './handProps';
import { buildMoveProp, buildScissors } from './moveProps';
import { boxOf, capsuleOf, PartBuilder, type RigMaterials, taperOf } from './rigParts';
import { WORLD_UNITS_PER_SCENE_UNIT as UNITS } from './viewMath';

const HALF = 0.5;

/** Paper colours of a file stack: buff, faded blue and dusty pink folders. */
const FILE_COLORS: readonly number[] = [0xd9bf8a, 0xbfa76f, 0x9fb2c4, 0xc99a9a, 0xd9bf8a, 0xa58b5e];
const TAPE_COLOR = 0xa8324a;
const FILE_COUNT = 13;
const FILE_WIDTH = 0.52;
const FILE_HEIGHT = 0.125;
const FILE_DEPTH = 0.44;
/** Sideways drift of each folder, in scene units; repeats through the stack for a wobbly look. */
const FILE_DRIFT: readonly number[] = [0, 0.03, -0.035, 0.05, -0.015, 0.04, -0.05, 0.02];
const FILE_TWIST: readonly number[] = [0, 0.12, -0.08, 0.05, -0.15, 0.1];
const FILE_STACK_X = 0.5;
const FILE_STACK_Z = -0.08;
const FILE_STACK_BASE_Y = 0.42;
const TAPE_THICKNESS = 0.018;
const TAPE_SHARE = 0.34;

const BACKPACK_COLOR = 0x8a4b2d;
const BACKPACK_POCKET_COLOR = 0x6f3b22;
const BEDROLL_COLOR = 0x8c8fa8;
const BACKPACK_WIDTH = 0.38;
const BACKPACK_LENGTH = 0.42;
const BACKPACK_DEPTH_SCALE = 0.86;
const BACKPACK_BEHIND = 0.56;
const BACKPACK_Y_SHARE = 0.74;
const POCKET_RADIUS = 0.18;
const POCKET_LENGTH = 0.1;
const POCKET_DROP = 0.12;
const POCKET_BEHIND = 0.3;
const BEDROLL_RADIUS = 0.115;
const BEDROLL_LENGTH = 0.58;
const BEDROLL_RISE = 0.56;
const STRAP_RADIUS = 0.025;
const STRAP_LENGTH_SHARE = 0.72;
const STRAP_X_SHARE = 0.52;
const STRAP_FRONT_SHARE = 0.82;

const BLAZER_WIDTH_SCALE = 1.95;
const BLAZER_DEPTH_SCALE = 1.5;
const BLAZER_LENGTH_SCALE = 1.34;
const BLAZER_DROP_SHARE = 0.12;
const PAD_WIDTH = 0.62;
const PAD_HEIGHT = 0.15;
const PAD_DEPTH = 0.36;
const PAD_X_SHARE = 0.72;
const PAD_ROUND_RISE = 0.04;
const SHIRT_V_WIDTH_SHARE = 0.46;
const SHIRT_V_HEIGHT_SHARE = 0.72;
const SHIRT_V_THICK = 0.03;
const LAPEL_COLOR = 0x46568a;
const LAPEL_LENGTH_SHARE = 0.86;
const LAPEL_WIDTH = 0.1;
const LAPEL_TILT = 0.3;
const LAPEL_X_SHARE = 0.3;
const LAPEL_FRONT_SHARE = 1.03;
const LAPEL_RISE_SHARE = 0.6;

const SHAWL_TAIL_LENGTH_SHARE = 0.86;
const SHAWL_TAIL_RADIUS = 0.1;
const SHAWL_TAIL_X_SHARE = 0.34;
const SHAWL_TAIL_FRONT_SHARE = 0.86;
const SHAWL_TAIL_DEPTH_SCALE = 0.42;
const SHAWL_TAIL_TILT = 0.18;

const LAPTOP_BODY_COLOR = 0x8e93a3;
const LAPTOP_SCREEN_COLOR = 0x9fe9ff;
const LAPTOP_CHART_COLORS: readonly number[] = [0xd6287f, 0x5b2a9d, 0xffbe2e];
const LAPTOP_WIDTH = 0.66;
const LAPTOP_LENGTH = 0.46;
const LAPTOP_THICK = 0.035;
const LAPTOP_SKIN = 0.008;
/** Lid angle past upright, leaning away from the fighter, in radians. */
const LAPTOP_OPEN = 0.26;
const LAPTOP_OUT = 0.12;
const LAPTOP_ABOVE_FIST = 0.12;
const LAPTOP_SCREEN_SHARE = 0.88;
const LAPTOP_BAR_WIDTH = 0.1;
const LAPTOP_BAR_STEP = 0.15;
const LAPTOP_BAR_BASE = 0.07;
const LAPTOP_BAR_HEIGHTS: readonly number[] = [0.12, 0.2, 0.28];

const BELT_MEGAPHONE_COLOR = 0xc9cdd6;
const BELT_MEGAPHONE_THROAT = 0x2a2c3a;
const BELT_MEGAPHONE_LENGTH = 0.36;
const BELT_MEGAPHONE_MOUTH = 0.16;
const BELT_MEGAPHONE_NECK = 0.05;
const BELT_MEGAPHONE_X_SHARE = 0.62;
const BELT_MEGAPHONE_Z = 0.08;
const BELT_MEGAPHONE_Y = 0.12;
const BELT_MEGAPHONE_TILT = -0.35;
const BELT_THROAT_SHARE = 0.84;
const BELT_THROAT_SEGMENTS = 14;
const BELT_THROAT_GAP = 0.012;

/** A small copy of a hand prop riding on the belt at rest, handle up and head toward the floor. */
const BELT_TOOL_SCALE = 0.46;
const BELT_TOOL_X_SHARE = 0.6;
const BELT_TOOL_Y = 0.3;
const BELT_TOOL_Z = 0.1;
const BELT_TOOL_LEAN = 0.2;

const REVEAL_PROP_OVERSHOOT = 1.08;

/** Where a costume can ride on a built body. */
export interface CostumeAnchors {
  root: THREE.Group;
  spine: THREE.Group;
  rightHand: THREE.Group;
}

/** The moving costume of one fighter. */
export interface Costume {
  update(frame: AnimationFrame, clockTicks: number): void;
}

/** True when a visual wears a prop. */
function wears(visual: FighterVisual, prop: WornProp): boolean {
  return visual.worn.includes(prop);
}

/** Adds an upright, wobbly tower of folders tied with tape; origin is the bottom of the stack. */
function buildFileStack(materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  for (let i = 0; i < FILE_COUNT; i++) {
    const drift = FILE_DRIFT[i % FILE_DRIFT.length] ?? 0;
    const twist = FILE_TWIST[i % FILE_TWIST.length] ?? 0;
    const color = FILE_COLORS[i % FILE_COLORS.length] ?? TAPE_COLOR;
    part.outlined(boxOf(FILE_WIDTH, FILE_HEIGHT, FILE_DEPTH), color, {
      position: [drift, FILE_HEIGHT * (i + HALF), 0],
      rotation: [0, twist, 0],
    });
  }
  const tall = FILE_COUNT * FILE_HEIGHT;
  part.lit(
    new THREE.BoxGeometry(FILE_WIDTH * TAPE_SHARE, tall, FILE_DEPTH + TAPE_THICKNESS * 2),
    TAPE_COLOR,
    { position: [0, tall * HALF, TAPE_THICKNESS] },
  );
  return part.build(materials);
}

/** Adds a bulging backpack with a bedroll on top and straps over the chest, to the torso part. */
function addBackpack(part: PartBuilder, body: BodySize): void {
  const y = body.torsoHeight * BACKPACK_Y_SHARE;
  const behind = -(body.torsoWidth * HALF + BACKPACK_BEHIND * HALF);
  part.outlined(capsuleOf(BACKPACK_WIDTH, BACKPACK_LENGTH), BACKPACK_COLOR, {
    position: [0, y, behind],
    scale: [1, 1, BACKPACK_DEPTH_SCALE],
  });
  part.outlined(capsuleOf(POCKET_RADIUS, POCKET_LENGTH), BACKPACK_POCKET_COLOR, {
    position: [0, y - POCKET_DROP, behind - POCKET_BEHIND],
    scale: [1, 1, BACKPACK_DEPTH_SCALE],
  });
  part.outlined(capsuleOf(BEDROLL_RADIUS, BEDROLL_LENGTH), BEDROLL_COLOR, {
    position: [0, y + BEDROLL_RISE, behind],
    rotation: [0, 0, Math.PI * HALF],
  });
  for (const side of [1, -1]) {
    part.lit(
      new THREE.CapsuleGeometry(STRAP_RADIUS, body.torsoHeight * STRAP_LENGTH_SHARE),
      BACKPACK_POCKET_COLOR,
      {
        position: [
          side * body.torsoWidth * STRAP_X_SHARE * HALF,
          body.torsoHeight * HALF,
          body.torsoWidth * HALF * STRAP_FRONT_SHARE,
        ],
      },
    );
  }
}

/** Adds the wide padded shoulders, open front and lapels of a too-big blazer. */
function addBlazerFront(
  part: PartBuilder,
  visual: FighterVisual,
  body: BodySize,
  radius: number,
): void {
  const front = radius * (BLAZER_DEPTH_SCALE / BLAZER_WIDTH_SCALE);
  part.lit(
    new THREE.BoxGeometry(
      radius * SHIRT_V_WIDTH_SHARE,
      body.torsoHeight * SHIRT_V_HEIGHT_SHARE,
      SHIRT_V_THICK,
    ),
    visual.palette.shirt,
    { position: [0, body.torsoHeight * LAPEL_RISE_SHARE, front] },
  );
  for (const side of [1, -1]) {
    part.outlined(boxOf(PAD_WIDTH, PAD_HEIGHT, PAD_DEPTH), visual.palette.vest, {
      position: [side * radius * PAD_X_SHARE, body.torsoHeight + PAD_ROUND_RISE, 0],
    });
    part.lit(
      new THREE.BoxGeometry(LAPEL_WIDTH, body.torsoHeight * LAPEL_LENGTH_SHARE, LAPEL_WIDTH),
      LAPEL_COLOR,
      {
        position: [
          side * radius * LAPEL_X_SHARE,
          body.torsoHeight * LAPEL_RISE_SHARE,
          front * LAPEL_FRONT_SHARE,
        ],
        rotation: [0, 0, side * LAPEL_TILT],
      },
    );
  }
}

/** Adds a blazer several sizes too big: boxy shoulders and a hem past the hips. */
function addBlazer(part: PartBuilder, visual: FighterVisual, body: BodySize): void {
  const radius = body.torsoWidth * HALF * BLAZER_WIDTH_SCALE;
  const length = Math.max(0, body.torsoHeight * BLAZER_LENGTH_SCALE - radius * 2);
  part.outlined(capsuleOf(radius, length), visual.palette.vest, {
    position: [0, body.torsoHeight * (HALF - BLAZER_DROP_SHARE), 0],
    scale: [1, 1, BLAZER_DEPTH_SCALE / BLAZER_WIDTH_SCALE],
  });
  addBlazerFront(part, visual, body, radius);
}

/** Adds the end of a shawl thrown over one shoulder and hanging down the chest. */
function addShawlTail(part: PartBuilder, visual: FighterVisual, body: BodySize): void {
  const length = body.torsoHeight * SHAWL_TAIL_LENGTH_SHARE;
  part.outlined(capsuleOf(SHAWL_TAIL_RADIUS, length), visual.palette.drape, {
    position: [
      body.torsoWidth * SHAWL_TAIL_X_SHARE,
      body.torsoHeight * HALF,
      body.torsoWidth * HALF * SHAWL_TAIL_FRONT_SHARE,
    ],
    rotation: [0, 0, SHAWL_TAIL_TILT],
    scale: [1, 1, SHAWL_TAIL_DEPTH_SCALE],
  });
}

/** Adds one bright screen with bars on one face of the lid; face +1 looks back at the fighter. */
function addLaptopScreen(part: PartBuilder, hingeY: number, hingeZ: number, face: 1 | -1): void {
  const tilt = [LAPTOP_OPEN, 0, 0] as const;
  const along = (distance: number, lift: number): readonly [number, number, number] => [
    0,
    hingeY - Math.sin(LAPTOP_OPEN) * distance + face * Math.cos(LAPTOP_OPEN) * lift,
    hingeZ + Math.cos(LAPTOP_OPEN) * distance + face * Math.sin(LAPTOP_OPEN) * lift,
  ];
  part.unlit(
    new THREE.BoxGeometry(
      LAPTOP_WIDTH * LAPTOP_SCREEN_SHARE,
      LAPTOP_SKIN,
      LAPTOP_LENGTH * LAPTOP_SCREEN_SHARE,
    ),
    LAPTOP_SCREEN_COLOR,
    { position: along(LAPTOP_LENGTH * HALF, LAPTOP_THICK * HALF), rotation: tilt },
  );
  LAPTOP_BAR_HEIGHTS.forEach((height, index) => {
    const [, y, z] = along(LAPTOP_BAR_BASE + height * HALF, LAPTOP_THICK * HALF + LAPTOP_SKIN);
    part.unlit(
      new THREE.BoxGeometry(LAPTOP_BAR_WIDTH, LAPTOP_SKIN, height),
      LAPTOP_CHART_COLORS[index] ?? LAPTOP_BODY_COLOR,
      { position: [(index - 1) * LAPTOP_BAR_STEP, y, z], rotation: tilt },
    );
  });
}

/**
 * Adds an open laptop riding on a forearm part. The forearm hangs along -y, so with the arm held out
 * level the base lies flat over the fist and the lid rises from the far end, bright on both faces.
 */
export function addLaptop(part: PartBuilder, fistY: number): void {
  const baseY = fistY - LAPTOP_OUT;
  part.outlined(boxOf(LAPTOP_WIDTH, LAPTOP_LENGTH, LAPTOP_THICK), LAPTOP_BODY_COLOR, {
    position: [0, baseY, LAPTOP_ABOVE_FIST],
  });
  const hingeY = baseY - LAPTOP_LENGTH * HALF;
  part.outlined(boxOf(LAPTOP_WIDTH, LAPTOP_THICK, LAPTOP_LENGTH), LAPTOP_BODY_COLOR, {
    position: [
      0,
      hingeY - Math.sin(LAPTOP_OPEN) * LAPTOP_LENGTH * HALF,
      LAPTOP_ABOVE_FIST + Math.cos(LAPTOP_OPEN) * LAPTOP_LENGTH * HALF,
    ],
    rotation: [LAPTOP_OPEN, 0, 0],
  });
  addLaptopScreen(part, hingeY, LAPTOP_ABOVE_FIST, 1);
  addLaptopScreen(part, hingeY, LAPTOP_ABOVE_FIST, -1);
}

/** Adds a megaphone hanging on the belt, so the orator is armed even at rest. */
function buildBeltMegaphone(body: BodySize, materials: RigMaterials): THREE.Group {
  const part = new PartBuilder();
  part.outlined(
    taperOf(BELT_MEGAPHONE_NECK, BELT_MEGAPHONE_MOUTH, BELT_MEGAPHONE_LENGTH),
    BELT_MEGAPHONE_COLOR,
  );
  part.unlit(
    new THREE.CircleGeometry(BELT_MEGAPHONE_MOUTH * BELT_THROAT_SHARE, BELT_THROAT_SEGMENTS),
    BELT_MEGAPHONE_THROAT,
    {
      position: [0, -BELT_MEGAPHONE_LENGTH * HALF - BELT_THROAT_GAP, 0],
      rotation: [Math.PI * HALF, 0, 0],
    },
  );
  const group = part.build(materials);
  group.position.set(-body.torsoWidth * BELT_MEGAPHONE_X_SHARE, BELT_MEGAPHONE_Y, BELT_MEGAPHONE_Z);
  group.rotation.x = BELT_MEGAPHONE_TILT;
  return group;
}

/** Adds worn pieces that merge into the torso. */
export function addTorsoWear(part: PartBuilder, visual: FighterVisual, body: BodySize): void {
  if (wears(visual, 'backpack')) addBackpack(part, body);
  if (wears(visual, 'blazer')) addBlazer(part, visual, body);
  if (wears(visual, 'shawl')) addShawlTail(part, visual, body);
  addGarments(part, visual, body);
}

/** Sizes a visual's torso in scene units. */
export function bodySizeOf(visual: FighterVisual): BodySize {
  return { torsoWidth: visual.torsoWidth / UNITS, torsoHeight: visual.torsoHeight / UNITS };
}

/** Which props one fighter needs ready, without repeats. */
function movePropsOf(visual: FighterVisual): MoveProp[] {
  const props = [visual.specialProp, visual.superProp].filter(
    (prop): prop is MoveProp => prop !== null,
  );
  return [...new Set(props)];
}

/** Places a cued move prop, or hides it. */
function applyCue(
  built: ReadonlyMap<MoveProp, ReturnType<typeof buildMoveProp>>,
  cue: PropCue | null,
): void {
  for (const [prop, item] of built) {
    const shown = cue !== null && cue.prop === prop && cue.reveal > 0;
    item.group.visible = shown;
    if (!shown || cue === null) continue;
    item.group.scale.setScalar(cue.reveal * REVEAL_PROP_OVERSHOOT);
    item.update?.(cue.progress);
  }
}

/** A tool riding on the belt, and the move prop that replaces it when the hand brings it out. */
interface BeltTool {
  group: THREE.Group;
  prop: MoveProp;
}

/** Hangs a small copy of a hand prop on the fighter's belt. */
function hangOnBelt(tool: THREE.Group, body: BodySize): THREE.Group {
  tool.scale.setScalar(BELT_TOOL_SCALE);
  tool.position.set(-body.torsoWidth * BELT_TOOL_X_SHARE, BELT_TOOL_Y, BELT_TOOL_Z);
  tool.rotation.z = -BELT_TOOL_LEAN;
  return tool;
}

/** Builds the tools a visual wears on its belt. */
function buildBeltTools(
  visual: FighterVisual,
  body: BodySize,
  materials: RigMaterials,
): BeltTool[] {
  const tools: BeltTool[] = [];
  if (wears(visual, 'beltMegaphone')) {
    tools.push({ group: buildBeltMegaphone(body, materials), prop: 'megaphone' });
  }
  if (wears(visual, 'beltGavel')) {
    tools.push({ group: hangOnBelt(buildGavel(materials), body), prop: 'gavel' });
  }
  if (wears(visual, 'beltScissors')) {
    tools.push({ group: hangOnBelt(buildScissors(materials), body), prop: 'giantScissors' });
  }
  return tools;
}

/** Dresses a built body and returns what moves each frame. */
export function buildCostume(
  visual: FighterVisual,
  anchors: CostumeAnchors,
  materials: RigMaterials,
): Costume {
  const body = bodySizeOf(visual);
  const sheets: ClothSheet[] = [];
  if (wears(visual, 'cape')) {
    sheets.push(createCape(CAPE_SHAPE, visual.palette.drape, body, materials));
  }
  if (wears(visual, 'shawl')) {
    sheets.push(createCape(SHAWL_SHAPE, visual.palette.drape, body, materials));
  }
  for (const sheet of sheets) anchors.spine.add(sheet.mesh);

  const stack = wears(visual, 'fileStack') ? buildFileStack(materials) : null;
  if (stack !== null) {
    stack.position.set(FILE_STACK_X, FILE_STACK_BASE_Y, FILE_STACK_Z);
    anchors.spine.add(stack);
  }
  const beltTools = buildBeltTools(visual, body, materials);
  for (const tool of beltTools) anchors.spine.add(tool.group);

  const moveProps = new Map(
    movePropsOf(visual).map((prop) => [prop, buildMoveProp(prop, anchors, materials)] as const),
  );
  for (const item of moveProps.values()) item.group.visible = false;

  return {
    update(frame: AnimationFrame, clockTicks: number): void {
      for (const sheet of sheets) sheet.update(frame.capeFlow, clockTicks);
      if (stack !== null) stack.rotation.x = frame.stackLean;
      for (const tool of beltTools) tool.group.visible = frame.cue?.prop !== tool.prop;
      applyCue(moveProps, frame.cue);
    },
  };
}

/**
 * Costumes: the worn props that give each fighter a silhouette (cape, file stack,
 * laptop, belt tools), and the showing and hiding of the move props built in moveProps.ts.
 * Every prop is a neutral everyday object with no symbols, flags or text; static pieces merge into the
 * body parts they ride on.
 */

import * as THREE from 'three';
import type { FighterVisual, MoveProp, WornProp } from '../core/types';
import type { AnimationFrame, PropCue } from './animations';
import { CAPE_SHAPE, type ClothSheet, createCape } from './cloth';
import { addGarments, type BodySize } from './garments';
import { buildGavel } from './handProps';
import { buildMoveProp, buildScissors } from './moveProps';
import { boxOf, PartBuilder, type RigMaterials, taperOf } from './rigParts';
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

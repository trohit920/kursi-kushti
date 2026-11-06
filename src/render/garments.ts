/**
 * Clothes cut to a body: kurta and kameez hems, neck cloths (muffler, stole, banded scarf, dupatta),
 * a camera on a strap and the cockroach costume's shell. Static pieces merge into the torso or pelvis,
 * so none of them adds a draw call. Everything is one plain colour or plain bands, with no text.
 */

import * as THREE from 'three';
import type { FighterVisual, HemStyle, WornProp } from '../core/types';
import { boxOf, capsuleOf, type PartBuilder, sphereOf, taperOf } from './rigParts';
import { WORLD_UNITS_PER_SCENE_UNIT as UNITS } from './viewMath';

const HALF = 0.5;
const TORSO_DEPTH_SCALE = 0.82;
/** A torso wider than tall is flattened to stay under the chin, with this much extra height kept. */
const WIDE_TORSO_ROUNDING = 0.12;
const BUTTON_COUNT = 3;
const BUTTON_SPACING = 0.13;
const BUTTON_TOP_OFFSET = 0.13;
const TORUS_RADIAL_SEGMENTS = 8;
const TORUS_TUBULAR_SEGMENTS = 18;
const LENS_SEGMENTS = 12;

/** Sizes of a body that a costume is cut to fit, in scene units. */
export interface BodySize {
  torsoWidth: number;
  torsoHeight: number;
}

/** Height scale that keeps a torso under the chin, 1 for any torso at least as tall as wide. */
export function torsoFlatten(width: number, height: number): number {
  return Math.min(1, height / width + WIDE_TORSO_ROUNDING);
}

/** How far the front of a torso stands from its centre at a height, on its flattened capsule. */
function torsoFrontAt(width: number, height: number, y: number): number {
  const radius = width * HALF;
  const halfStraight = Math.max(0, height - width) * HALF;
  const offset = Math.abs(y - height * HALF) / torsoFlatten(width, height);
  const beyond = Math.max(0, offset - halfStraight);
  const share = Math.min(1, beyond / radius);
  return radius * TORSO_DEPTH_SCALE * Math.sqrt(1 - share * share);
}

/** One button on a shirt front: its height and how far forward the cloth is there. */
export interface PlacketStation {
  y: number;
  z: number;
}

/** Where the buttons of a shirt front sit on the torso's surface; a T-shirt has none. */
export function placketStations(visual: FighterVisual): PlacketStation[] {
  if (visual.worn.includes('teeShirt')) return [];
  const width = visual.torsoWidth / UNITS;
  const height = visual.torsoHeight / UNITS;
  return Array.from({ length: BUTTON_COUNT }, (_, i) => {
    const y = height * HALF + BUTTON_TOP_OFFSET - i * BUTTON_SPACING;
    return { y, z: torsoFrontAt(width, height, y) };
  });
}

/** Length as a share of the leg, and the flare at the bottom as a share of the hips. */
const HEMS: Readonly<Record<Exclude<HemStyle, 'none'>, { length: number; flare: number }>> = {
  hip: { length: 0.24, flare: 1.14 },
  kurta: { length: 0.42, flare: 1.22 },
  kameez: { length: 0.54, flare: 1.34 },
};
const HEM_TOP_SHARE = 1.02;
const HEM_RISE = 0.1;

/** Adds the skirt of a kurta or kameez to the pelvis part, in the shirt's colour. */
export function addHem(
  part: PartBuilder,
  visual: FighterVisual,
  hipRadius: number,
  legLength: number,
): void {
  if (visual.hem === 'none') return;
  const { length, flare } = HEMS[visual.hem];
  const height = legLength * length + HEM_RISE;
  const top = hipRadius * HEM_TOP_SHARE;
  part.outlined(taperOf(top, top * flare, height), visual.palette.shirt, {
    position: [0, HEM_RISE - height * HALF, 0],
    scale: [1, 1, TORSO_DEPTH_SCALE],
  });
}

/** One hanging end of a neck cloth; x is a share of the torso's half width. */
interface ClothTail {
  x: number;
  length: number;
  width: number;
  tilt: number;
}

/** A cloth round the neck: a ring, or several stacked, with tails down the chest. */
interface NeckCloth {
  worn: WornProp;
  ringRadius: number;
  ringTube: number;
  ringCount: number;
  thickness: number;
  tails: readonly ClothTail[];
  /** Number of bands in alternating colours along each tail; 1 is one plain colour. */
  bands: number;
}

const NECK_CLOTHS: readonly NeckCloth[] = [
  {
    worn: 'muffler',
    ringRadius: 0.27,
    ringTube: 0.115,
    ringCount: 2,
    thickness: 0.07,
    tails: [{ x: 0.42, length: 0.62, width: 0.24, tilt: 0.06 }],
    bands: 1,
  },
  {
    worn: 'stole',
    ringRadius: 0.3,
    ringTube: 0.06,
    ringCount: 1,
    thickness: 0.035,
    tails: [
      { x: 0.46, length: 0.8, width: 0.17, tilt: 0.02 },
      { x: -0.46, length: 0.8, width: 0.17, tilt: -0.02 },
    ],
    bands: 1,
  },
  {
    worn: 'bandedScarf',
    ringRadius: 0.3,
    ringTube: 0.09,
    ringCount: 1,
    thickness: 0.045,
    tails: [{ x: 0.46, length: 0.92, width: 0.2, tilt: 0.04 }],
    bands: 5,
  },
  {
    worn: 'dupatta',
    ringRadius: 0.3,
    ringTube: 0.07,
    ringCount: 1,
    thickness: 0.035,
    tails: [
      { x: 0.42, length: 0.84, width: 0.26, tilt: 0.18 },
      { x: -0.62, length: 0.62, width: 0.18, tilt: -0.08 },
    ],
    bands: 1,
  },
];
const RING_STACK_RISE = 0.09;
const RING_SQUASH = 0.8;
const TAIL_TOP_SHARE = 0.98;
const TAIL_PROUD = 0.03;

/** Adds one hanging end of a neck cloth down the chest, in plain bands. */
function addTail(
  part: PartBuilder,
  cloth: NeckCloth,
  tail: ClothTail,
  visual: FighterVisual,
  body: BodySize,
): void {
  const halfWidth = body.torsoWidth * HALF;
  const across = Math.min(1, Math.abs(tail.x));
  const front =
    halfWidth * TORSO_DEPTH_SCALE * Math.sqrt(Math.max(0, 1 - across * across * HALF)) + TAIL_PROUD;
  const bandLength = tail.length / cloth.bands;
  for (let band = 0; band < cloth.bands; band++) {
    const drop = bandLength * (band + HALF);
    part.outlined(
      boxOf(tail.width, bandLength, cloth.thickness),
      band % 2 === 0 ? visual.palette.drape : visual.palette.accent,
      {
        position: [
          tail.x * halfWidth + Math.sin(tail.tilt) * drop,
          body.torsoHeight * TAIL_TOP_SHARE - Math.cos(tail.tilt) * drop,
          front,
        ],
        rotation: [0, 0, tail.tilt],
      },
    );
  }
}

/** Adds the neck cloth a visual wears, if any, to the torso part. */
export function addNeckCloth(part: PartBuilder, visual: FighterVisual, body: BodySize): void {
  for (const cloth of NECK_CLOTHS) {
    if (!visual.worn.includes(cloth.worn)) continue;
    for (let ring = 0; ring < cloth.ringCount; ring++) {
      const color =
        cloth.bands > 1 && ring % 2 === 0 ? visual.palette.accent : visual.palette.drape;
      part.outlined(
        (extra) =>
          new THREE.TorusGeometry(
            cloth.ringRadius,
            cloth.ringTube + extra,
            TORUS_RADIAL_SEGMENTS,
            TORUS_TUBULAR_SEGMENTS,
          ),
        color,
        {
          position: [0, body.torsoHeight + ring * RING_STACK_RISE, 0],
          rotation: [Math.PI * HALF, 0, 0],
          scale: [1, RING_SQUASH, 1],
        },
      );
    }
    for (const tail of cloth.tails) addTail(part, cloth, tail, visual, body);
  }
}

const CAMERA_BODY_COLOR = 0x23232b;
const CAMERA_LENS_COLOR = 0x6d7282;
const CAMERA_GLASS_COLOR = 0x3d6d8f;
const CAMERA_STRAP_COLOR = 0x1a1a22;
const CAMERA_WIDTH = 0.42;
const CAMERA_HEIGHT = 0.28;
const CAMERA_DEPTH = 0.17;
const CAMERA_Y_SHARE = 0.56;
const CAMERA_LENS_RADIUS = 0.105;
const CAMERA_LENS_LENGTH = 0.36;
const CAMERA_GLASS_SHARE = 0.72;
const CAMERA_GLASS_DEPTH = 0.02;
const STRAP_TUBE = 0.022;
const STRAP_RADIUS_X = 0.34;
const STRAP_TILT = 0.82;
const STRAP_ROUND_SEGMENTS = 6;

/** Adds a camera hanging on the chest from a strap round the neck. */
function addNeckCamera(part: PartBuilder, body: BodySize): void {
  const y = body.torsoHeight * CAMERA_Y_SHARE;
  const front = body.torsoWidth * HALF * TORSO_DEPTH_SCALE + CAMERA_DEPTH * HALF;
  part.outlined(boxOf(CAMERA_WIDTH, CAMERA_HEIGHT, CAMERA_DEPTH), CAMERA_BODY_COLOR, {
    position: [0, y, front],
  });
  const lensZ = front + CAMERA_DEPTH * HALF + CAMERA_LENS_LENGTH * HALF;
  part.outlined(
    taperOf(CAMERA_LENS_RADIUS, CAMERA_LENS_RADIUS, CAMERA_LENS_LENGTH),
    CAMERA_LENS_COLOR,
    {
      position: [0, y, lensZ],
      rotation: [Math.PI * HALF, 0, 0],
    },
  );
  part.lit(
    new THREE.CylinderGeometry(
      CAMERA_LENS_RADIUS * CAMERA_GLASS_SHARE,
      CAMERA_LENS_RADIUS * CAMERA_GLASS_SHARE,
      CAMERA_GLASS_DEPTH,
      LENS_SEGMENTS,
    ),
    CAMERA_GLASS_COLOR,
    {
      position: [0, y, lensZ + CAMERA_LENS_LENGTH * HALF],
      rotation: [Math.PI * HALF, 0, 0],
    },
  );
  part.lit(
    new THREE.TorusGeometry(
      STRAP_RADIUS_X,
      STRAP_TUBE,
      STRAP_ROUND_SEGMENTS,
      TORUS_TUBULAR_SEGMENTS,
    ),
    CAMERA_STRAP_COLOR,
    {
      position: [0, (y + body.torsoHeight) * HALF, front * HALF],
      rotation: [STRAP_TILT, 0, 0],
    },
  );
}

const SHELL_X_SHARE = 0.27;
const SHELL_Y_SHARE = 0.46;
const SHELL_BEHIND = 0.08;
const SHELL_WIDTH_SHARE = 0.36;
const SHELL_HEIGHT_SHARE = 0.86;
const SHELL_DEPTH = 0.2;
const SHELL_SPLAY = 0.1;
const BELLY_STRIPE_COUNT = 3;
const BELLY_STRIPE_HEIGHT = 0.05;
const BELLY_STRIPE_STEP = 0.2;
const BELLY_STRIPE_BASE_SHARE = 0.34;
const BELLY_STRIPE_WIDTH_SHARE = 0.72;
const BELLY_STRIPE_DEPTH = 0.02;
const STUB_LEG_RADIUS = 0.038;
const STUB_LEG_LENGTH = 0.32;
const STUB_LEG_TILT = 1.05;
const STUB_LEG_HEIGHTS: readonly number[] = [0.52, 0.28];
const STUB_LEG_X_SHARE = 0.56;

/** Adds the comic bug costume: a split wing shell on the back, a striped belly and spare legs. */
function addBugShell(part: PartBuilder, visual: FighterVisual, body: BodySize): void {
  const { drape, accent } = visual.palette;
  const halfWidth = body.torsoWidth * HALF;
  const depth = halfWidth * TORSO_DEPTH_SCALE;
  for (const side of [1, -1]) {
    part.outlined(sphereOf(1), drape, {
      position: [
        side * body.torsoWidth * SHELL_X_SHARE,
        body.torsoHeight * SHELL_Y_SHARE,
        -depth - SHELL_BEHIND,
      ],
      rotation: [0, 0, side * SHELL_SPLAY],
      scale: [
        body.torsoWidth * SHELL_WIDTH_SHARE,
        body.torsoHeight * SHELL_HEIGHT_SHARE,
        SHELL_DEPTH,
      ],
    });
    for (const height of STUB_LEG_HEIGHTS) {
      part.outlined(capsuleOf(STUB_LEG_RADIUS, STUB_LEG_LENGTH), accent, {
        position: [side * body.torsoWidth * STUB_LEG_X_SHARE, body.torsoHeight * height, 0],
        rotation: [0, 0, side * STUB_LEG_TILT],
      });
    }
  }
  for (let i = 0; i < BELLY_STRIPE_COUNT; i++) {
    part.lit(
      new THREE.BoxGeometry(
        body.torsoWidth * BELLY_STRIPE_WIDTH_SHARE,
        BELLY_STRIPE_HEIGHT,
        BELLY_STRIPE_DEPTH,
      ),
      accent,
      {
        position: [
          0,
          body.torsoHeight * BELLY_STRIPE_BASE_SHARE + (i - 1) * BELLY_STRIPE_STEP,
          depth,
        ],
      },
    );
  }
}

const BOTTLE_COLOR = 0xc9cdd6;
const BOTTLE_CAP_COLOR = 0x2a2c3a;
const BOTTLE_RADIUS = 0.08;
const BOTTLE_LENGTH = 0.2;
const BOTTLE_CAP_RADIUS = 0.05;
const BOTTLE_CAP_HEIGHT = 0.06;
const BOTTLE_X_SHARE = 0.56;
const BOTTLE_Y = 0.1;
const BOTTLE_Z = 0.1;

/** Adds a plain water bottle clipped to the belt. */
function addBeltBottle(part: PartBuilder, body: BodySize): void {
  const x = -body.torsoWidth * BOTTLE_X_SHARE;
  part.outlined(capsuleOf(BOTTLE_RADIUS, BOTTLE_LENGTH), BOTTLE_COLOR, {
    position: [x, BOTTLE_Y, BOTTLE_Z],
  });
  part.outlined(
    taperOf(BOTTLE_CAP_RADIUS, BOTTLE_CAP_RADIUS, BOTTLE_CAP_HEIGHT),
    BOTTLE_CAP_COLOR,
    {
      position: [x, BOTTLE_Y + BOTTLE_LENGTH * HALF + BOTTLE_RADIUS, BOTTLE_Z],
    },
  );
}

/** Adds the worn pieces in this file that merge into the torso part. */
export function addGarments(part: PartBuilder, visual: FighterVisual, body: BodySize): void {
  addNeckCloth(part, visual, body);
  if (visual.worn.includes('neckCamera')) addNeckCamera(part, body);
  if (visual.worn.includes('beltBottle')) addBeltBottle(part, body);
  if (visual.worn.includes('bugShell')) addBugShell(part, visual, body);
}

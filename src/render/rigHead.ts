/**
 * Builds a fighter's oversized head: skull, hair, ears, simple eyes, brows, nose, mouth, and the
 * beard, moustache, eyewear and headwear a visual asks for. Features sit on the head sphere by yaw and
 * pitch, and all of them merge into one rigid part; a visual with face data gets a sculpted head instead.
 */

import * as THREE from 'three';
import type { BrowStyle, FighterVisual, HairStyle, MouthStyle, PlainLook } from '../core/types';
import { buildSculptedHead } from './rigFace';
import { addHair } from './rigHair';
import { addBeard, addBugHood, addPlainCap } from './rigHeadwear';
import {
  barGeometry,
  capsuleOf,
  DARK_FEATURE_COLOR,
  dotGeometry,
  PartBuilder,
  type RigMaterials,
  sphereOf,
} from './rigParts';

/** Face layout in units of head radius; yaw is about the vertical axis from the head's front. */
const EYE_YAW = 0.36;
const EYE_PITCH = 0.1;
const EYE_RADIUS = 0.2;
const EYE_FLATTEN = 0.55;
const EYE_WHITE_COLOR = 0xfbf6e9;
const PUPIL_RADIUS = 0.105;
const PUPIL_FORWARD = 0.13;
const BROW_YAW = 0.36;
const BROW_PITCH = 0.38;
/** Brows take after the hair but stay well darker, so pale ones never read as bars on the forehead. */
const BROW_DARKEN = 0.72;
const NOSE_RADIUS = 0.16;
const NOSE_PITCH = -0.14;
const MOUTH_PITCH = -0.55;
const MOUTH_COLOR = 0x5c1f2a;
/** A lighter lip, so a mouth still shows against a dark beard. */
const BEARDED_MOUTH_COLOR = 0xc0626a;
const MOUTH_LENGTH = 0.3;
const MOUTH_RADIUS = 0.05;
const OPEN_MOUTH_RADIUS = 0.17;
const OPEN_MOUTH_FLATTEN = 0.3;
const SMIRK_TILT = 0.22;
const SMIRK_SHIFT = 0.1;
const EAR_YAW = 1.5;
const EAR_RADIUS = 0.2;
/** Styles that hide the ears, which would otherwise poke through at the sides. */
const HAIR_OVER_EARS: readonly HairStyle[] = ['bob', 'hooded'];
const HALF = 0.5;

/** Length, thickness and tilt of a brow, in head radii and radians; positive tilt slopes inward. */
const BROWS: Readonly<
  Record<BrowStyle, { length: number; radius: number; tilt: number; lift: number }>
> = {
  angry: { length: 0.36, radius: 0.065, tilt: 0.42, lift: 0 },
  raised: { length: 0.3, radius: 0.045, tilt: -0.1, lift: 0.1 },
  bushy: { length: 0.42, radius: 0.105, tilt: 0.16, lift: 0.03 },
  worried: { length: 0.3, radius: 0.05, tilt: -0.42, lift: 0.04 },
};

/** Moustache halves: length and thickness in head radii, droop and tip curl in radians. */
const MOUSTACHE_YAW = 0.25;
const MOUSTACHE_PITCH = -0.33;
/** How far facial hair and a mouth stand off the skull, so they sit on top of a beard. */
const FACIAL_HAIR_PROUD = 1.05;
const MOUSTACHES = {
  trim: { length: 0.36, radius: 0.058, droop: 0.26, tipRise: 0 },
  curved: { length: 0.38, radius: 0.085, droop: 0.3, tipRise: 0 },
  handlebar: { length: 0.56, radius: 0.1, droop: 0.12, tipRise: 0.34 },
} as const;
const HANDLEBAR_TIP_YAW = 0.72;
const HANDLEBAR_TIP_LENGTH = 0.17;
const HANDLEBAR_TIP_RADIUS = 0.065;

const LENS_WIDTH = 0.52;
const LENS_HEIGHT = 0.36;
const LENS_FORWARD = 1.1;
const FRAME_THICKNESS = 0.05;
const THIN_FRAME_THICKNESS = 0.026;
const FRAME_COLOR = 0x20202c;
const BRIDGE_LENGTH = 0.2;
const TEMPLE_LENGTH = 0.8;
const SHADE_COLOR = 0x101018;
const SHADE_RADIUS = 0.3;
const SHADE_FLATTEN: readonly [number, number, number] = [1.15, 0.72, 0.35];
const SHADE_YAW = 0.36;
const SHADE_PITCH = 0.1;
const SHADE_BAR_LENGTH = 0.32;
const SHADE_BAR_RADIUS = 0.05;

const HEADSET_BAND_RADIUS = 1.08;
const HEADSET_BAND_TUBE = 0.06;
const HEADSET_CUP_RADIUS = 0.26;
const HEADSET_CUP_YAW = 1.5;
const HEADSET_COLOR = 0x2a2c3a;
const MIC_ARM_LENGTH = 0.66;
const MIC_ARM_RADIUS = 0.035;
const MIC_ARM_TILT = 1;
const MIC_HEAD_RADIUS = 0.09;
const MIC_HEAD_AT: readonly [number, number, number] = [0.46, -0.62, 0.84];
const MIC_ARM_AT: readonly [number, number, number] = [0.74, -0.34, 0.54];
const TORUS_RADIAL_SEGMENTS = 8;
const TORUS_TUBULAR_SEGMENTS = 18;

/** Point on a sphere's surface from yaw and pitch angles off its front. */
function onSphere(radius: number, yaw: number, pitch: number): [number, number, number] {
  return [
    radius * Math.sin(yaw) * Math.cos(pitch),
    radius * Math.sin(pitch),
    radius * Math.cos(yaw) * Math.cos(pitch),
  ];
}

/** Adds one eye with its pupil. */
function addEye(part: PartBuilder, radius: number, side: 1 | -1): void {
  const seat = onSphere(radius * (1 - EYE_RADIUS * EYE_FLATTEN), side * EYE_YAW, EYE_PITCH);
  part.unlit(dotGeometry(EYE_RADIUS * radius), EYE_WHITE_COLOR, { position: seat });
  part.unlit(dotGeometry(PUPIL_RADIUS * radius), DARK_FEATURE_COLOR, {
    position: [seat[0], seat[1], seat[2] + PUPIL_FORWARD * radius],
  });
}

/** Roll of a brow on a side: a positive tilt lifts the outer end, sloping it down toward the nose. */
export function browRoll(side: 1 | -1, tilt: number): number {
  return side * tilt;
}

/** Adds one brow of a style. */
function addBrow(
  part: PartBuilder,
  radius: number,
  side: 1 | -1,
  style: BrowStyle,
  hairColor: number,
): void {
  const brow = BROWS[style];
  const color = new THREE.Color(hairColor)
    .lerp(new THREE.Color(DARK_FEATURE_COLOR), BROW_DARKEN)
    .getHex();
  part.unlit(barGeometry(brow.length * radius, brow.radius * radius), color, {
    position: onSphere(radius, side * BROW_YAW, BROW_PITCH + brow.lift),
    rotation: [0, side * BROW_YAW, browRoll(side, brow.tilt)],
  });
}

/** Adds one side of a moustache. */
function addMoustacheHalf(
  part: PartBuilder,
  visual: PlainLook,
  radius: number,
  side: 1 | -1,
): void {
  if (visual.moustache === 'none') return;
  const shape = MOUSTACHES[visual.moustache];
  const color = visual.palette.hair;
  part.unlit(barGeometry(shape.length * radius, shape.radius * radius), color, {
    position: onSphere(radius * FACIAL_HAIR_PROUD, side * MOUSTACHE_YAW, MOUSTACHE_PITCH),
    rotation: [0, side * MOUSTACHE_YAW, -side * shape.droop],
  });
  if (shape.tipRise === 0) return;
  part.solid(capsuleOf(HANDLEBAR_TIP_RADIUS * radius, HANDLEBAR_TIP_LENGTH * radius), color, {
    position: onSphere(radius, side * HANDLEBAR_TIP_YAW, MOUSTACHE_PITCH + shape.tipRise),
    rotation: [0, 0, -side * shape.tipRise],
  });
}

/** Adds a mouth of a style. */
function addMouth(part: PartBuilder, radius: number, style: MouthStyle, color: number): void {
  const seat = onSphere(radius * FACIAL_HAIR_PROUD, 0, MOUTH_PITCH);
  if (style === 'open') {
    part.unlit(dotGeometry(OPEN_MOUTH_RADIUS * radius), color, {
      position: seat,
      scale: [1, 1, OPEN_MOUTH_FLATTEN],
    });
    return;
  }
  const smirk = style === 'smirk';
  part.unlit(barGeometry(MOUTH_LENGTH * radius, MOUTH_RADIUS * radius), color, {
    position: smirk ? [seat[0] + SMIRK_SHIFT * radius, seat[1], seat[2]] : seat,
    rotation: [0, 0, smirk ? SMIRK_TILT : 0],
  });
}

/** Adds square-framed glasses, unmistakably not round, with the eyes showing through. */
function addSpectacles(part: PartBuilder, radius: number, frameShare: number): void {
  for (const side of [1, -1] as const) {
    const [x, y, z] = onSphere(radius * LENS_FORWARD, side * EYE_YAW, EYE_PITCH);
    const placement = { position: [x, y, z], rotation: [0, side * EYE_YAW, 0] } as const;
    const width = LENS_WIDTH * radius;
    const height = LENS_HEIGHT * radius;
    const frame = frameShare * radius;
    for (const edge of [1, -1]) {
      part.unlit(new THREE.BoxGeometry(frame, height, frame), FRAME_COLOR, {
        ...placement,
        position: [
          x + edge * width * HALF * Math.cos(EYE_YAW),
          y,
          z - edge * width * HALF * side * Math.sin(EYE_YAW),
        ],
      });
    }
    part.unlit(new THREE.BoxGeometry(width + frame, frame, frame), FRAME_COLOR, {
      ...placement,
      position: [x, y + height * HALF, z],
    });
    part.unlit(new THREE.BoxGeometry(width + frame, frame, frame), FRAME_COLOR, {
      ...placement,
      position: [x, y - height * HALF, z],
    });
    const edge = x + side * width * HALF * Math.cos(EYE_YAW);
    part.unlit(new THREE.BoxGeometry(frame, frame, TEMPLE_LENGTH * radius), FRAME_COLOR, {
      position: [edge, y + height * HALF, z - TEMPLE_LENGTH * radius * HALF],
    });
  }
  part.unlit(barGeometry(BRIDGE_LENGTH * radius, frameShare * radius * HALF), FRAME_COLOR, {
    position: onSphere(radius * LENS_FORWARD, 0, EYE_PITCH),
  });
}

/** Adds dark wraparound sunglasses that hide the eyes. */
function addSunglasses(part: PartBuilder, radius: number): void {
  for (const side of [1, -1] as const) {
    part.solid(sphereOf(SHADE_RADIUS * radius), SHADE_COLOR, {
      position: onSphere(radius, side * SHADE_YAW, SHADE_PITCH),
      rotation: [0, side * SHADE_YAW, 0],
      scale: SHADE_FLATTEN,
    });
  }
  part.unlit(barGeometry(SHADE_BAR_LENGTH * radius, SHADE_BAR_RADIUS * radius), SHADE_COLOR, {
    position: onSphere(radius * LENS_FORWARD, 0, SHADE_PITCH),
  });
}

/** Adds a presenter headset with a boom microphone, in place of glasses for the technocrat. */
function addHeadset(part: PartBuilder, radius: number): void {
  const band = new THREE.TorusGeometry(
    HEADSET_BAND_RADIUS * radius,
    HEADSET_BAND_TUBE * radius,
    TORUS_RADIAL_SEGMENTS,
    TORUS_TUBULAR_SEGMENTS,
    Math.PI,
  );
  part.lit(band, HEADSET_COLOR);
  for (const side of [1, -1] as const) {
    part.solid(sphereOf(HEADSET_CUP_RADIUS * radius), HEADSET_COLOR, {
      position: onSphere(radius, side * HEADSET_CUP_YAW, 0),
    });
  }
  const at = (point: readonly [number, number, number]): [number, number, number] => [
    point[0] * radius,
    point[1] * radius,
    point[2] * radius,
  ];
  part.lit(
    new THREE.CapsuleGeometry(MIC_ARM_RADIUS * radius, MIC_ARM_LENGTH * radius),
    HEADSET_COLOR,
    { position: at(MIC_ARM_AT), rotation: [MIC_ARM_TILT, 0, MIC_ARM_TILT] },
  );
  part.unlit(dotGeometry(MIC_HEAD_RADIUS * radius), DARK_FEATURE_COLOR, {
    position: at(MIC_HEAD_AT),
  });
}

/** Builds the head as one merged part, with its centre at the group's origin. */
export function buildHead(
  visual: FighterVisual,
  radius: number,
  materials: RigMaterials,
): THREE.Group {
  const { palette } = visual;
  if (visual.face !== undefined) return buildSculptedHead(visual.face, visual, radius, materials);
  const part = new PartBuilder();
  part.solid(sphereOf(radius), palette.skin);
  part.useFinish('hair');
  addHair(part, visual.hair, radius, palette.hair);
  addBeard(part, visual.beard, radius, palette.hair);
  part.useFinish('cloth');
  const wearsShades = visual.worn.includes('sunglasses');
  const earsShow = !HAIR_OVER_EARS.includes(visual.hair);
  for (const side of [1, -1] as const) {
    if (earsShow) {
      part.solid(sphereOf(EAR_RADIUS * radius), palette.skin, {
        position: onSphere(radius, side * EAR_YAW, 0),
      });
    }
    if (!wearsShades) {
      addEye(part, radius, side);
      addBrow(part, radius, side, visual.brows, palette.hair);
    }
    addMoustacheHalf(part, visual, radius, side);
  }
  part.solid(sphereOf(NOSE_RADIUS * radius), palette.skin, {
    position: onSphere(radius, 0, NOSE_PITCH),
  });
  const lightLip = visual.beard === 'short';
  addMouth(part, radius, visual.mouth, lightLip ? BEARDED_MOUTH_COLOR : MOUTH_COLOR);
  if (visual.worn.includes('spectacles')) addSpectacles(part, radius, FRAME_THICKNESS);
  if (visual.worn.includes('thinGlasses')) addSpectacles(part, radius, THIN_FRAME_THICKNESS);
  if (visual.worn.includes('plainCap')) addPlainCap(part, radius, palette.accent);
  if (visual.worn.includes('bugHood')) addBugHood(part, radius, palette.drape, palette.accent);
  if (wearsShades) addSunglasses(part, radius);
  if (visual.worn.includes('headset')) addHeadset(part, radius);
  return part.build(materials);
}

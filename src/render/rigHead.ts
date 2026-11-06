/**
 * Builds a fighter's oversized head: skull, hair, ears, simple eyes, brows, nose, mouth, and the
 * moustache and eyewear a visual asks for. Features sit on the head sphere by yaw and pitch, and all
 * of them merge into one rigid part. Eyewear is square-framed or dark and comes with no fixed outfit.
 */

import * as THREE from 'three';
import type { BrowStyle, FighterVisual, MouthStyle } from '../core/types';
import { addHair } from './rigHair';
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
const BROW_PITCH = 0.42;
const NOSE_RADIUS = 0.16;
const NOSE_PITCH = -0.14;
const MOUTH_PITCH = -0.55;
const MOUTH_COLOR = 0x5c1f2a;
const MOUTH_LENGTH = 0.3;
const MOUTH_RADIUS = 0.05;
const OPEN_MOUTH_RADIUS = 0.17;
const OPEN_MOUTH_FLATTEN = 0.3;
const SMIRK_TILT = 0.22;
const SMIRK_SHIFT = 0.1;
const EAR_YAW = 1.5;
const EAR_RADIUS = 0.2;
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
const MOUSTACHES = {
  curved: { length: 0.38, radius: 0.085, droop: 0.45, tipRise: 0 },
  handlebar: { length: 0.56, radius: 0.1, droop: 0.12, tipRise: 0.34 },
} as const;
const HANDLEBAR_TIP_YAW = 0.72;
const HANDLEBAR_TIP_LENGTH = 0.17;
const HANDLEBAR_TIP_RADIUS = 0.065;

const LENS_WIDTH = 0.52;
const LENS_HEIGHT = 0.36;
const LENS_FORWARD = 1.1;
const FRAME_THICKNESS = 0.05;
const FRAME_COLOR = 0x20202c;
const LENS_COLOR = 0xdcebea;
const LENS_THICKNESS = 0.02;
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

/** Adds one brow of a style. */
function addBrow(part: PartBuilder, radius: number, side: 1 | -1, style: BrowStyle): void {
  const brow = BROWS[style];
  part.unlit(barGeometry(brow.length * radius, brow.radius * radius), DARK_FEATURE_COLOR, {
    position: onSphere(radius, side * BROW_YAW, BROW_PITCH + brow.lift),
    rotation: [0, side * BROW_YAW, -side * brow.tilt],
  });
}

/** Adds one side of a moustache. */
function addMoustacheHalf(
  part: PartBuilder,
  visual: FighterVisual,
  radius: number,
  side: 1 | -1,
): void {
  if (visual.moustache === 'none') return;
  const shape = MOUSTACHES[visual.moustache];
  part.unlit(barGeometry(shape.length * radius, shape.radius * radius), DARK_FEATURE_COLOR, {
    position: onSphere(radius, side * MOUSTACHE_YAW, MOUSTACHE_PITCH),
    rotation: [0, side * MOUSTACHE_YAW, -side * shape.droop],
  });
  if (shape.tipRise === 0) return;
  part.outlined(
    capsuleOf(HANDLEBAR_TIP_RADIUS * radius, HANDLEBAR_TIP_LENGTH * radius),
    DARK_FEATURE_COLOR,
    {
      position: onSphere(radius, side * HANDLEBAR_TIP_YAW, MOUSTACHE_PITCH + shape.tipRise),
      rotation: [0, 0, -side * shape.tipRise],
    },
  );
}

/** Adds a mouth of a style. */
function addMouth(part: PartBuilder, radius: number, style: MouthStyle): void {
  const seat = onSphere(radius, 0, MOUTH_PITCH);
  if (style === 'open') {
    part.unlit(dotGeometry(OPEN_MOUTH_RADIUS * radius), MOUTH_COLOR, {
      position: seat,
      scale: [1, 1, OPEN_MOUTH_FLATTEN],
    });
    return;
  }
  const smirk = style === 'smirk';
  part.unlit(barGeometry(MOUTH_LENGTH * radius, MOUTH_RADIUS * radius), MOUTH_COLOR, {
    position: smirk ? [seat[0] + SMIRK_SHIFT * radius, seat[1], seat[2]] : seat,
    rotation: [0, 0, smirk ? SMIRK_TILT : 0],
  });
}

/** Adds square-framed reading spectacles, unmistakably not round. */
function addSpectacles(part: PartBuilder, radius: number): void {
  for (const side of [1, -1] as const) {
    const [x, y, z] = onSphere(radius * LENS_FORWARD, side * EYE_YAW, EYE_PITCH);
    const placement = { position: [x, y, z], rotation: [0, side * EYE_YAW, 0] } as const;
    const width = LENS_WIDTH * radius;
    const height = LENS_HEIGHT * radius;
    const frame = FRAME_THICKNESS * radius;
    const glass = new THREE.BoxGeometry(width, height, LENS_THICKNESS * radius);
    part.unlit(glass, LENS_COLOR, placement);
    part.unlit(new THREE.BoxGeometry(width + frame, frame, frame), FRAME_COLOR, {
      ...placement,
      position: [x, y + height * HALF, z],
    });
    part.unlit(new THREE.BoxGeometry(width + frame, frame, frame), FRAME_COLOR, {
      ...placement,
      position: [x, y - height * HALF, z],
    });
    const edge = x + side * width * HALF * Math.cos(EYE_YAW);
    part.unlit(new THREE.BoxGeometry(frame, height, TEMPLE_LENGTH * radius), FRAME_COLOR, {
      position: [edge, y, z - TEMPLE_LENGTH * radius * HALF],
    });
  }
  part.unlit(barGeometry(BRIDGE_LENGTH * radius, FRAME_THICKNESS * radius * HALF), FRAME_COLOR, {
    position: onSphere(radius * LENS_FORWARD, 0, EYE_PITCH),
  });
}

/** Adds dark wraparound sunglasses that hide the eyes. */
function addSunglasses(part: PartBuilder, radius: number): void {
  for (const side of [1, -1] as const) {
    part.outlined(sphereOf(SHADE_RADIUS * radius), SHADE_COLOR, {
      position: onSphere(radius, side * SHADE_YAW, SHADE_PITCH),
      rotation: [0, side * SHADE_YAW, 0],
      scale: SHADE_FLATTEN,
    });
  }
  part.unlit(barGeometry(SHADE_BAR_LENGTH * radius, SHADE_BAR_RADIUS * radius), SHADE_COLOR, {
    position: onSphere(radius * LENS_FORWARD, 0, SHADE_PITCH),
  });
}

/** Adds a call-centre headset with a boom microphone, in place of glasses for the technocrat. */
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
    part.outlined(sphereOf(HEADSET_CUP_RADIUS * radius), HEADSET_COLOR, {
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
  const part = new PartBuilder();
  part.outlined(sphereOf(radius), palette.skin);
  addHair(part, visual.hair, radius, palette.hair);
  const wearsShades = visual.worn.includes('sunglasses');
  for (const side of [1, -1] as const) {
    part.outlined(sphereOf(EAR_RADIUS * radius), palette.skin, {
      position: onSphere(radius, side * EAR_YAW, 0),
    });
    if (!wearsShades) {
      addEye(part, radius, side);
      addBrow(part, radius, side, visual.brows);
    }
    addMoustacheHalf(part, visual, radius, side);
  }
  part.outlined(sphereOf(NOSE_RADIUS * radius), palette.skin, {
    position: onSphere(radius, 0, NOSE_PITCH),
  });
  addMouth(part, radius, visual.mouth);
  if (visual.worn.includes('spectacles')) addSpectacles(part, radius);
  if (wearsShades) addSunglasses(part, radius);
  if (visual.worn.includes('headset')) addHeadset(part, radius);
  return part.build(materials);
}

/**
 * What sits on a head besides hair: beards, the one plain cap, and the comic cockroach hood with its
 * antennae. All merge into the rigid head part, and all sizes are in head radii. The cap and hood are
 * blank, with no text, symbol or badge; nothing here is religious dress.
 */

import * as THREE from 'three';
import type { BeardStyle } from '../core/types';
import { capOf } from './rigHair';
import { barGeometry, capsuleOf, dotGeometry, type PartBuilder, sphereOf } from './rigParts';

const HALF = 0.5;

/** A beard: a cap over the jaw, tipped forward, with a chin blob; a full one adds sideburn straps. */
interface BeardShape {
  share: number;
  tilt: number;
  chinSize: number;
  chinAt: readonly [number, number, number];
  chinStretch: readonly [number, number, number];
}

const BEARDS: Readonly<Record<Exclude<BeardStyle, 'none'>, BeardShape>> = {
  short: {
    share: 0.24,
    tilt: 0.5,
    chinSize: 0.22,
    chinAt: [0, -0.92, 0.36],
    chinStretch: [1.3, 0.72, 0.8],
  },
  full: {
    share: 0.28,
    tilt: 0.46,
    chinSize: 0.27,
    chinAt: [0, -0.92, 0.38],
    chinStretch: [1.25, 0.74, 0.82],
  },
};
const BEARD_STRAP_SIZE = 0.12;
const BEARD_STRAP_AT: readonly [number, number, number] = [0.9, -0.36, 0.24];
const BEARD_STRAP_STRETCH: readonly [number, number, number] = [0.6, 1.9, 0.9];

/** Adds a beard in the hair colour; it covers the jaw and leaves the mouth to sit on top. */
export function addBeard(
  part: PartBuilder,
  style: BeardStyle,
  radius: number,
  color: number,
): void {
  if (style === 'none') return;
  const shape = BEARDS[style];
  part.outlined(capOf(radius, shape.share), color, { rotation: [Math.PI - shape.tilt, 0, 0] });
  const [chinX, chinY, chinZ] = shape.chinAt;
  part.outlined(sphereOf(shape.chinSize * radius), color, {
    position: [chinX * radius, chinY * radius, chinZ * radius],
    scale: shape.chinStretch,
  });
  if (style !== 'full') return;
  const [strapX, strapY, strapZ] = BEARD_STRAP_AT;
  for (const side of [1, -1]) {
    part.outlined(sphereOf(BEARD_STRAP_SIZE * radius), color, {
      position: [side * strapX * radius, strapY * radius, strapZ * radius],
      scale: BEARD_STRAP_STRETCH,
    });
  }
}

/** A low boat-shaped cap: straight sides and a flat top, oval and long front to back. */
const CAP_RISE = 0.84;
const CAP_BACK = -0.06;
const CAP_BACK_TILT = -0.16;
const CAP_TOP_RADIUS = 0.44;
const CAP_BOTTOM_RADIUS = 0.8;
const CAP_HEIGHT = 0.42;
const CAP_DEPTH_STRETCH = 1.44;
const CAP_SEGMENTS = 24;
const CAP_CREASE_SHADE = 0.72;
const CAP_CREASE_RADIUS = 0.018;
const CAP_CREASE_LENGTH = 1.4;

/** Adds the plain cap: one colour with a crease along the top, and no text or symbol. */
export function addPlainCap(part: PartBuilder, radius: number, color: number): void {
  const crease = new THREE.Color(color).multiplyScalar(CAP_CREASE_SHADE).getHex();
  const tilt = [CAP_BACK_TILT, 0, 0] as const;
  const y = CAP_RISE * radius;
  const z = CAP_BACK * radius;
  part.outlined(
    (extra) =>
      new THREE.CylinderGeometry(
        CAP_TOP_RADIUS * radius + extra,
        CAP_BOTTOM_RADIUS * radius + extra,
        CAP_HEIGHT * radius + extra,
        CAP_SEGMENTS,
      ),
    color,
    { position: [0, y, z], rotation: tilt, scale: [1, 1, CAP_DEPTH_STRETCH] },
  );
  part.unlit(barGeometry(CAP_CREASE_LENGTH * radius, CAP_CREASE_RADIUS * radius), crease, {
    position: [
      0,
      y + CAP_HEIGHT * radius * HALF,
      z + Math.sin(CAP_BACK_TILT) * CAP_HEIGHT * radius * HALF,
    ],
    rotation: [CAP_BACK_TILT, Math.PI * HALF, 0],
  });
}

const HOOD_GROWTH = 1.05;
const HOOD_SHARE = 0.62;
const HOOD_TILT = -0.72;
const BUG_EYE_SIZE = 0.34;
const BUG_EYE_AT: readonly [number, number, number] = [0.52, 0.8, 0.48];
const BUG_EYE_COLOR = 0x170c06;
const BUG_GLINT_SIZE = 0.09;
const BUG_GLINT_COLOR = 0xfff6e0;
const BUG_GLINT_SHIFT: readonly [number, number, number] = [-0.08, 0.16, 0.28];
const ANTENNA_RADIUS = 0.04;
const ANTENNA_TIP_SIZE = 0.085;
/** Joints of one antenna on the +x side, in head radii, rising and arcing out and back. */
const ANTENNA_JOINTS: ReadonlyArray<readonly [number, number, number]> = [
  [0.3, 1, 0.3],
  [0.52, 1.56, 0.2],
  [0.94, 2.02, -0.08],
  [1.5, 2.2, -0.34],
];
const MANDIBLE_SIZE = 0.13;
const MANDIBLE_AT: readonly [number, number, number] = [0.36, -0.86, 0.62];
const MANDIBLE_STRETCH: readonly [number, number, number] = [0.8, 1.5, 0.8];

/** Adds a capsule from one point to another. */
function addSegment(
  part: PartBuilder,
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  radius: number,
  color: number,
): void {
  const start = new THREE.Vector3(...from);
  const span = new THREE.Vector3(...to).sub(start);
  const spin = new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), span.clone().normalize()),
  );
  const middle = start.addScaledVector(span, HALF);
  part.outlined(capsuleOf(radius, span.length()), color, {
    position: [middle.x, middle.y, middle.z],
    rotation: [spin.x, spin.y, spin.z],
  });
}

/** Adds one long curling antenna. */
function addAntenna(part: PartBuilder, radius: number, color: number, side: 1 | -1): void {
  const points = ANTENNA_JOINTS.map(
    ([x, y, z]) => [side * x * radius, y * radius, z * radius] as const,
  );
  points.slice(1).forEach((point, index) => {
    const previous = points[index];
    if (previous !== undefined) addSegment(part, previous, point, ANTENNA_RADIUS * radius, color);
  });
  const tip = points[points.length - 1];
  if (tip !== undefined) {
    part.outlined(sphereOf(ANTENNA_TIP_SIZE * radius), color, { position: tip });
  }
}

/** Adds the comic bug hood: a shell over the head with bulging eyes, antennae and small mandibles. */
export function addBugHood(part: PartBuilder, radius: number, shell: number, trim: number): void {
  part.outlined(capOf(radius * HOOD_GROWTH, HOOD_SHARE), shell, { rotation: [HOOD_TILT, 0, 0] });
  const [eyeX, eyeY, eyeZ] = BUG_EYE_AT;
  const [glintX, glintY, glintZ] = BUG_GLINT_SHIFT;
  const [jawX, jawY, jawZ] = MANDIBLE_AT;
  for (const side of [1, -1] as const) {
    part.outlined(sphereOf(BUG_EYE_SIZE * radius), BUG_EYE_COLOR, {
      position: [side * eyeX * radius, eyeY * radius, eyeZ * radius],
    });
    part.unlit(dotGeometry(BUG_GLINT_SIZE * radius), BUG_GLINT_COLOR, {
      position: [
        (side * eyeX + glintX) * radius,
        (eyeY + glintY) * radius,
        (eyeZ + glintZ) * radius,
      ],
    });
    part.outlined(sphereOf(MANDIBLE_SIZE * radius), trim, {
      position: [side * jawX * radius, jawY * radius, jawZ * radius],
      scale: MANDIBLE_STRETCH,
    });
    addAntenna(part, radius, trim, side);
  }
}

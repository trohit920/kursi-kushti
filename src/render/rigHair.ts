/**
 * Hair of a fighter, one silhouette per style, in units of head radius. Hair is the strongest cue at
 * small sizes, so each style changes the outline of the head rather than only its colour. All styles
 * are generic cartoon shapes with no headwear of any kind.
 */

import * as THREE from 'three';
import type { HairStyle } from '../core/types';
import {
  type PartBuilder,
  type Placement,
  RADIAL_SEGMENTS,
  SPHERE_HEIGHT_SEGMENTS,
  SPHERE_WIDTH_SEGMENTS,
  sphereOf,
} from './rigParts';
import type { GeometryBuilder } from './toon';

const CAP_GROWTH = 1.04;
const FULL_TURN = Math.PI * 2;
const HALF = 0.5;

/** One blob of a hairstyle, in head radii. */
interface Blob {
  size: number;
  at: readonly [number, number, number];
  stretch?: readonly [number, number, number];
}

/** Geometry builder of a cap over the top of a head: the share is of the half turn it covers. */
function capOf(radius: number, share: number): GeometryBuilder {
  return (extra) =>
    new THREE.SphereGeometry(
      radius * CAP_GROWTH + extra,
      SPHERE_WIDTH_SEGMENTS,
      SPHERE_HEIGHT_SEGMENTS,
      0,
      FULL_TURN,
      0,
      Math.PI * share,
    );
}

/** Adds a cap of hair tilted back on the head. */
function addCap(
  part: PartBuilder,
  radius: number,
  color: number,
  share: number,
  tilt: number,
): void {
  part.outlined(capOf(radius, share), color, { rotation: [tilt, 0, 0] });
}

/** Adds blobs of hair given in head radii. */
function addBlobs(part: PartBuilder, radius: number, color: number, blobs: readonly Blob[]): void {
  for (const blob of blobs) {
    const placement: Placement = {
      position: [blob.at[0] * radius, blob.at[1] * radius, blob.at[2] * radius],
      scale: blob.stretch ?? [1, 1, 1],
    };
    part.outlined(sphereOf(blob.size * radius), color, placement);
  }
}

const COMMON_CAP_SHARE = 0.52;
const COMMON_CAP_TILT = -0.42;

const QUIFF_BLOBS: readonly Blob[] = [
  { size: 0.46, at: [0.04, 0.74, 0.6], stretch: [1.75, 0.82, 0.95] },
  { size: 0.3, at: [-0.6, 0.66, 0.46], stretch: [1.2, 0.8, 1] },
];
const SIDE_PART_RIDGE: readonly Blob[] = [
  { size: 0.34, at: [-0.34, 0.74, 0.34], stretch: [1.5, 0.6, 1.3] },
  { size: 0.22, at: [0.5, 0.72, 0.3], stretch: [1, 0.55, 1.3] },
];
const FLOPPY_BLOBS: readonly Blob[] = [
  { size: 0.44, at: [-0.3, 0.72, 0.6], stretch: [1.35, 0.8, 0.8] },
  { size: 0.3, at: [0.28, 0.82, 0.52], stretch: [1.3, 0.8, 0.8] },
  { size: 0.2, at: [-0.76, 0.34, 0.5] },
];
const RECEDING_BLOBS: readonly Blob[] = [
  { size: 0.34, at: [0.84, 0.2, -0.26], stretch: [0.8, 1.15, 1.2] },
  { size: 0.34, at: [-0.84, 0.2, -0.26], stretch: [0.8, 1.15, 1.2] },
  { size: 0.46, at: [0, 0.24, -0.76], stretch: [1.35, 1, 0.7] },
];
const SIDEBURN_BLOBS: readonly Blob[] = [
  { size: 0.16, at: [0.92, 0.02, 0.2], stretch: [0.6, 1.5, 0.8] },
  { size: 0.16, at: [-0.92, 0.02, 0.2], stretch: [0.6, 1.5, 0.8] },
];
const COMBED_BLOBS: readonly Blob[] = [
  { size: 0.4, at: [0.24, 0.86, 0.14], stretch: [1.7, 0.42, 1.8] },
];
const MANE_BLOBS: readonly Blob[] = [
  { size: 0.6, at: [0, 0.66, 0.26], stretch: [1.62, 0.86, 1.32] },
  { size: 0.56, at: [0.62, 0.34, -0.42] },
  { size: 0.56, at: [-0.62, 0.34, -0.42] },
  { size: 0.62, at: [0, 0.3, -0.82] },
  { size: 0.44, at: [0.66, -0.34, -0.56] },
  { size: 0.44, at: [-0.66, -0.34, -0.56] },
  { size: 0.46, at: [0, -0.46, -0.78] },
];

/** Spikes of the spiky style, by yaw and pitch from the front of the head, in radians. */
const SPIKES: ReadonlyArray<readonly [number, number]> = [
  [0, 0.95],
  [0.75, 0.95],
  [-0.75, 0.95],
  [1.6, 0.8],
  [-1.6, 0.8],
  [2.5, 0.85],
  [-2.5, 0.85],
  [3.14, 0.75],
  [0, 1.45],
  [1.57, 1.3],
  [-1.57, 1.3],
];
const SPIKE_LENGTH = 0.62;
const SPIKE_WIDTH = 0.26;
const SPIKE_SEATED = 0.86;

/** Adds the sharp cones of the spiky style. */
function addSpikes(part: PartBuilder, radius: number, color: number): void {
  for (const [yaw, pitch] of SPIKES) {
    const direction = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
    const spin = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction),
    );
    const seat = direction.multiplyScalar(radius * SPIKE_SEATED + SPIKE_LENGTH * radius * HALF);
    const cone: GeometryBuilder = (extra) =>
      new THREE.ConeGeometry(
        SPIKE_WIDTH * radius + extra,
        SPIKE_LENGTH * radius + extra,
        RADIAL_SEGMENTS,
      );
    part.outlined(cone, color, {
      position: [seat.x, seat.y, seat.z],
      rotation: [spin.x, spin.y, spin.z],
    });
  }
}

/** Adds the hair of a style to a head part. */
export function addHair(part: PartBuilder, style: HairStyle, radius: number, color: number): void {
  switch (style) {
    case 'quiff':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addBlobs(part, radius, color, QUIFF_BLOBS);
      return;
    case 'sidePart':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addBlobs(part, radius, color, SIDE_PART_RIDGE);
      return;
    case 'shaved':
      addBlobs(part, radius, color, SIDEBURN_BLOBS);
      return;
    case 'floppy':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addBlobs(part, radius, color, FLOPPY_BLOBS);
      return;
    case 'receding':
      addBlobs(part, radius, color, RECEDING_BLOBS);
      return;
    case 'combed':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addBlobs(part, radius, color, COMBED_BLOBS);
      return;
    case 'spiky':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addSpikes(part, radius, color);
      return;
    case 'mane':
      addCap(part, radius, color, COMMON_CAP_SHARE, COMMON_CAP_TILT);
      addBlobs(part, radius, color, MANE_BLOBS);
      return;
  }
}

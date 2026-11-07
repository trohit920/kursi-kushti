/**
 * Face data of the sculpted caricature heads, as a cartoonist's measurements in whole hundredths of a
 * head radius and of a radian. Every leader fills in the same fields, and only public appearance goes
 * here: bone, hair and glasses, with no markers of faith, party or anything else.
 */

import type { FaceSculpt } from '../faceTypes';

/** Broad cheeks, a wide rounded white beard, a high swept-back dome, a heavy nose and thin frames. */
export const MODY_FACE: FaceSculpt = {
  skull: { width: 90, height: 90, depth: 96, rise: 20, back: 8 },
  jaw: { width: 84, height: 60, depth: 74, drop: 26 },
  chin: { width: 36, height: 20, drop: 78, forward: 42 },
  cheek: { x: 54, y: -10, size: 32, forward: 52 },
  nose: { topY: 14, tipY: -16, length: 22, bridge: 11, tip: 15, wing: 17, wingSize: 12 },
  ear: { y: 2, size: 32, flare: 36, back: 6 },
  brow: { ridge: 8, x: 12, y: 36, length: 46, thick: 7, arch: 5, fall: 8 },
  eye: { x: 33, y: 15, width: 16, open: 6, fall: 3, iris: 7, socket: 5 },
  lips: { y: -54, width: 26, upper: 4, lower: 7, smile: 8, open: 2 },
  crease: { bag: 90, smile: 60, forehead: 90, crow: 80 },
  hair: {
    hairline: [
      [-314, -30],
      [-190, 5],
      [-155, 30],
      [-128, 30],
      [-100, 52],
      [-62, 78],
      [0, 90],
      [62, 78],
      [100, 52],
      [128, 30],
      [155, 30],
      [190, 5],
      [314, -30],
    ],
    thick: 6,
    puffs: [{ yaw: 0, pitch: 90, lift: 13, spreadYaw: 75, spreadPitch: 60 }],
    locks: 14,
    partX: 0,
    partDepth: 0,
  },
  beard: {
    edge: [
      [0, -67],
      [16, -67],
      [26, -60],
      [33, -50],
      [46, -38],
      [60, -30],
      [76, -16],
      [84, 2],
      [90, 44],
    ],
    thick: 7,
    chinLength: 13,
    chinWidth: 50,
    backYaw: 165,
  },
  moustache: { y: -40, width: 37, height: 9, droop: 15, thick: 8, greyPct: 0 },
  glasses: { y: 15, x: 34, width: 25, height: 12, frame: 1, color: 0xd8cfae },
};

/** A narrow long face, big ears, short dark hair, dark thin frames and a short greying moustache. */
export const KEJRI_FACE: FaceSculpt = {
  skull: { width: 80, height: 88, depth: 92, rise: 22, back: 6 },
  jaw: { width: 56, height: 62, depth: 64, drop: 32 },
  chin: { width: 22, height: 16, drop: 86, forward: 42 },
  cheek: { x: 36, y: -14, size: 24, forward: 56 },
  nose: { topY: 12, tipY: -18, length: 14, bridge: 8, tip: 14, wing: 15, wingSize: 10 },
  ear: { y: 2, size: 33, flare: 55, back: 2 },
  brow: { ridge: 5, x: 12, y: 32, length: 38, thick: 5, arch: 4, fall: 8 },
  eye: { x: 31, y: 14, width: 15, open: 8, fall: 3, iris: 7, socket: 4 },
  lips: { y: -54, width: 28, upper: 3, lower: 5, smile: 9, open: 0 },
  crease: { bag: 40, smile: 70, forehead: 30, crow: 40 },
  hair: {
    hairline: [
      [-314, -28],
      [-190, 0],
      [-150, 40],
      [-128, 8],
      [-105, 52],
      [-68, 70],
      [-30, 64],
      [0, 58],
      [30, 58],
      [68, 66],
      [105, 52],
      [128, 8],
      [150, 40],
      [190, 0],
      [314, -28],
    ],
    thick: 5,
    puffs: [
      { yaw: 0, pitch: 85, lift: 11, spreadYaw: 58, spreadPitch: 55 },
      { yaw: 40, pitch: 80, lift: 5, spreadYaw: 36, spreadPitch: 32 },
    ],
    locks: 14,
    partX: -42,
    partDepth: 3,
  },
  beard: null,
  moustache: { y: -38, width: 28, height: 7, droop: 4, thick: 6, greyPct: 18 },
  glasses: { y: 13, x: 31, width: 24, height: 13, frame: 2, color: 0x2a2a30 },
};

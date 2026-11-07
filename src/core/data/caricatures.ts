/**
 * Face data of the sculpted caricature heads, as a cartoonist's measurements in whole hundredths of a
 * head radius and of a radian, built to proportions studied by eye and then pushed on a few traits. Every
 * leader fills in the same fields, and only public appearance goes here: bone, hair and glasses.
 */

import type { FaceSculpt } from '../faceTypes';

/**
 * Studied: face 1.27 times as long as wide, forehead over a third of it, long ears from brow to mouth,
 * small narrow eyes, a broad nose and a wide mouth. Pushed: the high bare dome, the broad nose and the
 * tapering white beard framing an arced moustache.
 */
export const MODY_FACE: FaceSculpt = {
  skull: { width: 88, height: 90, depth: 98, rise: 34, back: 8 },
  jaw: { width: 80, height: 72, depth: 74, drop: 42 },
  chin: { width: 38, height: 16, drop: 98, forward: 40 },
  cheek: { x: 50, y: -20, size: 30, forward: 46 },
  nose: { topY: 14, tipY: -28, length: 20, bridge: 12, tip: 14, wing: 20, wingSize: 11 },
  ear: { y: -27, size: 38, flare: 42, back: -2 },
  brow: { ridge: 8, x: 14, y: 20, length: 52, thick: 4, arch: 3, fall: 3 },
  eye: { x: 40, y: 4, width: 14, open: 5, fall: 1, iris: 5, socket: 7 },
  lips: { y: -69, width: 38, upper: 2, lower: 8, smile: 7, open: 4 },
  crease: { bag: 100, smile: 120, forehead: 90, crow: 90 },
  hair: {
    hairline: [
      [-314, -40],
      [-200, -10],
      [-150, 30],
      [-128, 30],
      [-100, 66],
      [-60, 96],
      [0, 108],
      [60, 96],
      [100, 66],
      [128, 30],
      [150, 30],
      [200, -10],
      [314, -40],
    ],
    thick: 4,
    puffs: [{ yaw: 0, pitch: 90, lift: 3, spreadYaw: 70, spreadPitch: 50 }],
    locks: 20,
    partX: 0,
    partDepth: 0,
    sparsePct: 70,
    greyPct: 0,
  },
  beard: {
    edge: [
      [0, -88],
      [20, -88],
      [34, -82],
      [42, -70],
      [54, -52],
      [72, -42],
      [84, -28],
      [88, 0],
    ],
    thick: 8,
    chinLength: 28,
    chinWidth: 64,
    backYaw: 132,
  },
  moustache: { y: -52, width: 47, height: 8, droop: 16, thick: 7, greyPct: 0 },
  glasses: { y: 2, x: 37, width: 26, height: 14, frame: 2, color: 0xe8dcae },
};

/**
 * Studied: thin metal frames, narrow eyes, a broad short nose, a bushy straight moustache as wide as the
 * mouth, short dark hair greying at the temples, ears from brow to nose. Pushed: a leaner, longer face
 * than the study, and the muffler.
 */
export const KEJRI_FACE: FaceSculpt = {
  skull: { width: 66, height: 83, depth: 92, rise: 25, back: 6 },
  jaw: { width: 58, height: 72, depth: 64, drop: 42 },
  chin: { width: 24, height: 15, drop: 100, forward: 42 },
  cheek: { x: 36, y: -14, size: 22, forward: 44 },
  nose: { topY: 6, tipY: -34, length: 13, bridge: 10, tip: 14, wing: 20, wingSize: 9 },
  ear: { y: -12, size: 33, flare: 40, back: -2 },
  brow: { ridge: 5, x: 12, y: 17, length: 44, thick: 3, arch: 3, fall: 2 },
  eye: { x: 31, y: 0, width: 12, open: 4, fall: 1, iris: 4, socket: 6 },
  lips: { y: -68, width: 31, upper: 3, lower: 6, smile: 6, open: 0 },
  crease: { bag: 40, smile: 120, forehead: 40, crow: 60 },
  hair: {
    hairline: [
      [-314, -30],
      [-200, -5],
      [-150, 24],
      [-122, 10],
      [-100, 40],
      [-64, 66],
      [-30, 68],
      [0, 74],
      [30, 80],
      [64, 72],
      [100, 40],
      [122, 10],
      [150, 24],
      [200, -5],
      [314, -30],
    ],
    thick: 4,
    puffs: [{ yaw: 15, pitch: 85, lift: 8, spreadYaw: 52, spreadPitch: 48 }],
    locks: 16,
    partX: -44,
    partDepth: 2,
    sparsePct: 0,
    greyPct: 30,
  },
  beard: null,
  moustache: { y: -56, width: 34, height: 8, droop: 2, thick: 7, greyPct: 22 },
  glasses: { y: -5, x: 31, width: 24, height: 15, frame: 2, color: 0x3b3a40 },
};

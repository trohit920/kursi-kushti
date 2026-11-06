/**
 * The per-fighter parts of the match scene: what each fighter's slot holds, how its shadow and feet
 * ring are built, and how much each event excites the crowd. The match view moves these every frame;
 * this file only makes them.
 */

import * as THREE from 'three';
import type { FighterVisual, GameEvent } from '../core/types';
import type { AnimationContext, AnimationFrame } from './animations';
import { overlayMaterial } from './materials';
import { createRig, type FighterRig } from './rig';
import { FEET_RING_RADIUS } from './viewMath';

const SHADOW_RADIUS = 0.8;
/** Above the zones, which lie lower on the floor. */
const SHADOW_Y = 0.07;
const SHADOW_SEGMENTS = 24;
export const SHADOW_OPACITY = 0.72;
const SHADOW_TEXTURE_SIZE = 128;
/** Draw order after the zones, so a shadow always shows on top of a warning. */
const SHADOW_RENDER_ORDER = 5;

const RING_THICKNESS = 0.06;
const RING_SEGMENTS = 40;
/** Just above the shadow. */
const RING_Y = 0.08;
const RING_OPACITY = 0.95;
const RING_RENDER_ORDER = 6;
const SHADOW_COLOR_STOPS: ReadonlyArray<[number, string]> = [
  [0, 'rgba(23,18,31,1)'],
  [0.55, 'rgba(23,18,31,0.75)'],
  [1, 'rgba(23,18,31,0)'],
];

const HALF = 0.5;

/** Crowd excitement of each big moment, 0 to 1. */
const ROAR_HIT = 0.16;
const ROAR_BIG_HIT = 0.6;
const ROAR_PERFECT = 0.55;
const ROAR_GUARD_BREAK = 0.7;
const ROAR_SUPER = 0.8;
const ROAR_KO = 1;
/** Damage from which a hit makes the crowd jump. */
const BIG_HIT_DAMAGE = 100;

/** Returns how much an event excites the crowd, 0 for none. */
export function roarOf(event: GameEvent): number {
  switch (event.type) {
    case 'hit':
      return event.damage >= BIG_HIT_DAMAGE ? ROAR_BIG_HIT : ROAR_HIT;
    case 'perfectBlock':
      return ROAR_PERFECT;
    case 'guardBreak':
      return ROAR_GUARD_BREAK;
    case 'superStart':
      return ROAR_SUPER;
    case 'ko':
      return ROAR_KO;
    case 'tableBreak':
      return ROAR_BIG_HIT;
    case 'fighterRise':
      return ROAR_PERFECT;
    default:
      return 0;
  }
}

/** Per-fighter render data. */
export interface FighterSlot {
  rig: FighterRig;
  shadow: THREE.Mesh;
  shadowMaterial: THREE.MeshBasicMaterial;
  /** Coloured ring on the floor at the true edge of the fighter's body. */
  feetRing: THREE.Mesh;
  frame: AnimationFrame | null;
  /** Ticks since a hit last landed, a KO began and a win began; null when none is running. */
  ages: AnimationContext;
  /** Interpolated x and z of the fighter, in world units. */
  worldX: number;
  worldZ: number;
  /** Smoothed direction the fighter faces, as a yaw in radians. */
  heading: number;
  flashTicksLeft: number;
}

/** Paints the soft round blob used as a contact shadow. */
function createShadowTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = SHADOW_TEXTURE_SIZE;
  canvas.height = SHADOW_TEXTURE_SIZE;
  const context = canvas.getContext('2d');
  if (context !== null) {
    const center = SHADOW_TEXTURE_SIZE * HALF;
    const gradient = context.createRadialGradient(center, center, 0, center, center, center);
    for (const [stop, color] of SHADOW_COLOR_STOPS) gradient.addColorStop(stop, color);
    context.fillStyle = gradient;
    context.fillRect(0, 0, SHADOW_TEXTURE_SIZE, SHADOW_TEXTURE_SIZE);
  }
  return new THREE.CanvasTexture(canvas);
}

/**
 * Builds the flat ring round a fighter's feet in that player's colour. It draws over bodies, as its
 * job is to show where the fighter behind stands when the one in front hides them.
 */
function createFeetRing(color: number): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(FEET_RING_RADIUS - RING_THICKNESS, FEET_RING_RADIUS, RING_SEGMENTS),
    overlayMaterial({
      color,
      transparent: true,
      opacity: RING_OPACITY,
      depthWrite: false,
      depthTest: false,
    }),
  );
  ring.rotation.x = -Math.PI * HALF;
  ring.position.y = RING_Y;
  ring.renderOrder = RING_RENDER_ORDER;
  return ring;
}

/** Builds the rig, shadow and feet ring of one fighter and adds them to the scene. */
export function createSlot(
  scene: THREE.Scene,
  visual: FighterVisual,
  ringColor: number,
): FighterSlot {
  const rig = createRig(visual);
  const shadowMaterial = overlayMaterial({
    map: createShadowTexture(),
    transparent: true,
    opacity: SHADOW_OPACITY,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(SHADOW_RADIUS, SHADOW_SEGMENTS),
    shadowMaterial,
  );
  shadow.rotation.x = -Math.PI * HALF;
  shadow.position.y = SHADOW_Y;
  shadow.renderOrder = SHADOW_RENDER_ORDER;
  const feetRing = createFeetRing(ringColor);
  scene.add(rig.root, shadow, feetRing);
  return {
    rig,
    shadow,
    shadowMaterial,
    feetRing,
    frame: null,
    ages: { impactAge: null, koAge: null, winAge: null },
    worldX: 0,
    worldZ: 0,
    heading: 0,
    flashTicksLeft: 0,
  };
}

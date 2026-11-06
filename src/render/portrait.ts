/**
 * Live 3D fighters for the menus: one renderer draws up to two fighters, each on a little podium, over
 * a transparent canvas that sits behind a screen's type. The loop runs only while the stage exists,
 * and under reduced motion it draws once per change instead of animating.
 */

import * as THREE from 'three';
import { getFighterDef } from '../core/data/fighters';
import { createFighter } from '../core/rounds';
import type { FighterState } from '../core/types';
import { type AnimationContext, animationFor, RESTING_CONTEXT } from './animations';
import { createRig, type FighterRig } from './rig';
import { createToonGradient, disposeTree } from './toon';
import { createWebGlRenderer, MAX_PIXEL_RATIO, releaseWebGlRenderer } from './webgl';

const CAMERA_FOV_DEGREES = 24;
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 60;
/** Scene units from the bottom to the top of the canvas; room for the tallest prop on a podium. */
const VISIBLE_HEIGHT = 4.4;
/** Share of the canvas height below the floor line, left clear for the roster strip. */
const GROUND_SCREEN_FRACTION = 0.3;
const CAMERA_TILT_HEIGHT = 0.5;
const HALF = 0.5;
const HALF_TURN_DEGREES = 180;
/** Yaw of a fighter from facing the camera toward the other side, in radians. */
const FIGHTER_YAW = 0.5;
/** Yaw of a knocked-out fighter, so the body lies along the screen and reads as flat on the floor. */
const KNOCKED_OUT_YAW = 1.3;
/** Shift of a knocked-out fighter away from the head, which centres the body on the podium. */
const KNOCKED_OUT_CENTERING = 0.62;
/** Ticks a pose has been running when motion is reduced: fully risen, or fully down, and still. */
const SETTLED_AGE_TICKS = 120;
const TICKS_PER_MS = 0.06;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const PODIUM_RADIUS = 0.82;
const PODIUM_HEIGHT = 0.28;
const PODIUM_SEGMENTS = 40;
const PODIUM_DEPTH_OFFSET = 0.1;
const PODIUM_COLORS: readonly [number, number] = [0xffbe2e, 0xd6287f];
const OUTLINE_COLOR = 0x17121f;
const OUTLINE_SCALE = 1.05;

const HEMISPHERE_SKY = 0xfff0d8;
const HEMISPHERE_GROUND = 0x5b2a9d;
const HEMISPHERE_INTENSITY = 1.5;
const KEY_LIGHT_COLOR = 0xffffff;
const KEY_LIGHT_INTENSITY = 2.2;
const KEY_LIGHT_POSITION: readonly [number, number, number] = [2, 6, 7];

const WORLD_X = 800;
const SIDES = [0, 1] as const;

/** Where a slot stands, as a share of the half-width from the centre: -1 left edge, 1 right edge. */
export type StageAnchors = readonly [number, number];

/** How a fighter stands on a podium. */
export type StageMood = 'ready' | 'winner' | 'knockedOut';

/** What a slot shows. */
interface StageFighter {
  rig: FighterRig;
  state: FighterState;
  mood: StageMood;
  /** Stage time at which the slot was filled, in ticks; null until the first frame draws it. */
  shownAtTick: number | null;
}

/** Animation context of a mood some ticks after the fighter appeared. */
function contextOf(mood: StageMood, age: number): AnimationContext {
  if (mood === 'winner') return { ...RESTING_CONTEXT, winAge: age };
  if (mood === 'knockedOut') return { ...RESTING_CONTEXT, koAge: age };
  return RESTING_CONTEXT;
}

/** Builds a podium with an inverted-hull outline, standing with its top at floor level. */
function createPodium(color: number, gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const geometry = new THREE.CylinderGeometry(
    PODIUM_RADIUS,
    PODIUM_RADIUS,
    PODIUM_HEIGHT,
    PODIUM_SEGMENTS,
  );
  const body = new THREE.Mesh(
    geometry,
    new THREE.MeshToonMaterial({ color, gradientMap: gradient }),
  );
  const hull = new THREE.Mesh(
    geometry.clone(),
    new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide }),
  );
  hull.scale.setScalar(OUTLINE_SCALE);
  group.add(body, hull);
  group.position.set(0, -PODIUM_HEIGHT * HALF, -PODIUM_DEPTH_OFFSET);
  return group;
}

/** Draws the fighters of a menu screen. */
export class PortraitStage {
  readonly renderer: THREE.WebGLRenderer;
  private readonly canvas = document.createElement('canvas');
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(
    CAMERA_FOV_DEGREES,
    1,
    CAMERA_NEAR,
    CAMERA_FAR,
  );
  private readonly gradient = createToonGradient();
  private readonly podiums: [THREE.Group, THREE.Group];
  private readonly fighters: [StageFighter | null, StageFighter | null] = [null, null];
  private readonly reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
  private readonly onResize = (): void => this.resize();
  private anchors: StageAnchors = [0, 0];
  private frameHandle: number | null = null;

  constructor() {
    this.canvas.className = 'portrait-stage';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.renderer = createWebGlRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.setClearColor(0, 0);
    this.podiums = [
      createPodium(PODIUM_COLORS[0], this.gradient),
      createPodium(PODIUM_COLORS[1], this.gradient),
    ];
    this.scene.add(
      new THREE.HemisphereLight(HEMISPHERE_SKY, HEMISPHERE_GROUND, HEMISPHERE_INTENSITY),
    );
    const key = new THREE.DirectionalLight(KEY_LIGHT_COLOR, KEY_LIGHT_INTENSITY);
    key.position.set(...KEY_LIGHT_POSITION);
    this.scene.add(key, ...this.podiums);
    window.addEventListener('resize', this.onResize);
    this.resize();
    this.scheduleFrame();
  }

  /** Moves the canvas into a screen, behind its type. */
  attachTo(parent: HTMLElement): void {
    parent.prepend(this.canvas);
    this.scheduleFrame();
  }

  /** Sets where the two slots stand. */
  setAnchors(anchors: StageAnchors): void {
    this.anchors = anchors;
    this.placeSlots();
    this.scheduleFrame();
  }

  /** Puts a fighter on a slot's podium in a mood, or clears the slot with null. */
  show(side: 0 | 1, fighterId: string | null, mood: StageMood = 'ready'): void {
    const current = this.fighters[side];
    if (current !== null) {
      this.scene.remove(current.rig.root);
      current.rig.dispose();
      this.fighters[side] = null;
    }
    if (fighterId !== null) {
      const rig = createRig(getFighterDef(fighterId).visual);
      const state = createFighter(fighterId, WORLD_X, side === 0 ? 1 : -1);
      if (mood === 'knockedOut') state.action = 'ko';
      this.scene.add(rig.root);
      this.fighters[side] = { rig, state, mood, shownAtTick: null };
    }
    this.placeSlots();
    this.scheduleFrame();
  }

  /** Stops drawing and frees the renderer, its context and every fighter. */
  dispose(): void {
    if (this.frameHandle !== null) cancelAnimationFrame(this.frameHandle);
    this.frameHandle = null;
    window.removeEventListener('resize', this.onResize);
    for (const side of SIDES) this.fighters[side]?.rig.dispose();
    for (const podium of this.podiums) disposeTree(podium);
    this.gradient.dispose();
    releaseWebGlRenderer(this.renderer);
    this.canvas.remove();
  }

  /** Asks for a frame unless one is already waiting. */
  private scheduleFrame(): void {
    if (this.frameHandle === null) this.frameHandle = requestAnimationFrame(this.onFrame);
  }

  /** Poses and draws the fighters, and keeps looping unless motion is reduced. */
  private readonly onFrame = (nowMs: number): void => {
    this.frameHandle = null;
    const reduced = this.reducedMotion.matches;
    const tick = reduced ? 0 : Math.trunc(nowMs * TICKS_PER_MS);
    for (const side of SIDES) {
      const fighter = this.fighters[side];
      if (fighter === null) continue;
      fighter.shownAtTick ??= tick;
      const age = reduced ? SETTLED_AGE_TICKS : tick - fighter.shownAtTick;
      fighter.rig.applyFrame(animationFor(fighter.state, tick, contextOf(fighter.mood, age)), tick);
    }
    this.renderer.render(this.scene, this.camera);
    if (!reduced) this.scheduleFrame();
  };

  /** Stands each fighter and podium at its anchor, turned toward the middle of the pair. */
  private placeSlots(): void {
    const halfWidth = VISIBLE_HEIGHT * HALF * this.camera.aspect;
    for (const side of SIDES) {
      const x = this.anchors[side] * halfWidth;
      this.podiums[side].position.x = x;
      const fighter = this.fighters[side];
      if (fighter === null) continue;
      const isOut = fighter.state.action === 'ko';
      fighter.rig.root.position.x = isOut ? x - KNOCKED_OUT_CENTERING : x;
      const yaw = isOut ? KNOCKED_OUT_YAW : FIGHTER_YAW;
      fighter.rig.root.rotation.y = fighter.state.facing * yaw;
    }
  }

  /** Matches the renderer to the window and frames the floor line above the roster strip. */
  private resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    const halfAngle = (CAMERA_FOV_DEGREES * Math.PI) / (2 * HALF_TURN_DEGREES);
    const distance = VISIBLE_HEIGHT / (2 * Math.tan(halfAngle));
    const lookY = VISIBLE_HEIGHT * (HALF - GROUND_SCREEN_FRACTION);
    this.camera.position.set(0, lookY + CAMERA_TILT_HEIGHT, distance);
    this.camera.lookAt(0, lookY, 0);
    this.camera.updateProjectionMatrix();
    this.placeSlots();
    this.scheduleFrame();
  }
}

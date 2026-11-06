/**
 * The Three.js view of a match: owns the renderer, camera, arena and two fighter rigs. Each frame
 * it interpolates between the last two simulation states, then smooths pose, facing and camera, so
 * motion is fluid at any frame rate. It only reads match state and never changes it.
 */

import * as THREE from 'three';
import { SHIELD_HP } from '../core/constants';
import type { FighterVisual, GameEvent, MatchState } from '../core/types';
import { type Arena, createArena } from './arena';
import { Fx, type ShakeOffset } from './fx';
import { blendPose, fighterAtRest, type JointAngles, poseFor } from './poses';
import { createRig, type FighterRig } from './rig';
import { TelegraphView } from './telegraphView';
import { disposeTree } from './toon';
import {
  CAMERA_FOV_DEGREES,
  type CameraFrame,
  frameCamera,
  interpolatePosition,
  lerp,
  smoothingFactor,
  worldToSceneX,
  worldToSceneY,
} from './viewMath';

/** Longest device pixel ratio the renderer uses, to protect fill rate on high-density screens. */
const MAX_PIXEL_RATIO = 2;
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 120;
/** Height of the camera above where it looks, in scene units, which gives the slight tilt. */
const CAMERA_TILT_HEIGHT = 0.9;
/** Share of the gap the camera closes per tick. */
const CAMERA_RATE = 0.09;
/** Share of the gap a pose closes per tick. */
const POSE_RATE = 0.55;
/** Slower pose change for the fall to the floor on a KO. */
const KO_POSE_RATE = 0.14;
/** Share of the gap the facing turn closes per tick. */
const FACING_RATE = 0.3;
/** Yaw of a fighter away from facing the camera, in radians: a three-quarter view. */
const BASE_YAW = 0.95;
const FLASH_TICKS = 9;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const FLASH_STRENGTH = 0.42;

const SHADOW_RADIUS = 0.85;
const SHADOW_Y = 0.02;
const SHADOW_SEGMENTS = 24;
const SHADOW_OPACITY = 0.5;
const SHADOW_TEXTURE_SIZE = 128;
const SHADOW_DEPTH_SCALE = 0.6;
/** Height above the ground at which the shadow reaches its smallest, in scene units. */
const SHADOW_FADE_HEIGHT = 3;
const SHADOW_MIN_SCALE = 0.45;
const SHADOW_COLOR_STOPS: ReadonlyArray<[number, string]> = [
  [0, 'rgba(23,18,31,1)'],
  [0.55, 'rgba(23,18,31,0.75)'],
  [1, 'rgba(23,18,31,0)'],
];

const HALF = 0.5;
const FIGHTER_SIDES = [0, 1] as const;

/** Raised when the browser cannot provide the WebGL the game needs. */
export class WebGlUnavailableError extends Error {
  constructor() {
    super('WebGL is not available.');
    this.name = 'WebGlUnavailableError';
  }
}

/** Per-fighter render data. */
interface FighterSlot {
  rig: FighterRig;
  shadow: THREE.Mesh;
  shadowMaterial: THREE.MeshBasicMaterial;
  pose: JointAngles | null;
  /** Interpolated x of the fighter, in world units. */
  worldX: number;
  facing: number;
  flashTicksLeft: number;
}

/** Throws unless a throwaway canvas can get a WebGL2 context. */
function assertWebGl(): void {
  if (document.createElement('canvas').getContext('webgl2') === null) {
    throw new WebGlUnavailableError();
  }
}

/** Creates the renderer, turning any context failure into the domain error. */
function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  assertWebGl();
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch {
    throw new WebGlUnavailableError();
  }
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

/** Builds the rig and shadow of one fighter and adds them to the scene. */
function createSlot(scene: THREE.Scene, visual: FighterVisual): FighterSlot {
  const rig = createRig(visual);
  const shadowMaterial = new THREE.MeshBasicMaterial({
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
  scene.add(rig.root, shadow);
  return { rig, shadow, shadowMaterial, pose: null, worldX: 0, facing: 0, flashTicksLeft: 0 };
}

/** Draws a match into a canvas. */
export class MatchView {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly arena: Arena;
  private readonly slots: [FighterSlot, FighterSlot];
  private readonly onResize = (): void => this.resize();
  private previous: MatchState | null = null;
  private current: MatchState | null = null;
  private renderTime = 0;
  private frame: CameraFrame | null = null;
  private readonly fx: Fx;
  private readonly telegraphs: TelegraphView;
  private readonly reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);

  constructor(canvas: HTMLCanvasElement, visuals: readonly [FighterVisual, FighterVisual]) {
    this.renderer = createRenderer(canvas);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEGREES, 1, CAMERA_NEAR, CAMERA_FAR);
    this.arena = createArena();
    this.scene.background = this.arena.background;
    this.scene.add(this.arena.group);
    this.slots = [createSlot(this.scene, visuals[0]), createSlot(this.scene, visuals[1])];
    const reduceMotion = (): boolean => this.reducedMotion.matches;
    this.fx = new Fx(this.scene, {
      fighterPoint: (side) => ({ x: this.slots[side].worldX, y: 0 }),
      flash: (side) => {
        this.slots[side].flashTicksLeft = FLASH_TICKS;
      },
      reduceMotion,
    });
    this.telegraphs = new TelegraphView(this.scene, reduceMotion);
    this.resize();
    window.addEventListener('resize', this.onResize);
  }

  /** Reacts to one step's events: hits, blocks and breaks spawn effects. */
  consume(events: readonly GameEvent[]): void {
    this.fx.consume(events);
  }

  /** Draws the state; alpha is how far this frame sits between the previous and current ticks. */
  sync(state: MatchState, alpha: number): void {
    const elapsedTicks = this.trackState(state, alpha);
    const previous = this.previous ?? state;
    for (const side of FIGHTER_SIDES) this.syncFighter(side, previous, state, alpha, elapsedTicks);
    this.telegraphs.sync(state.telegraphs, state.tick + alpha);
    this.fx.update(Math.max(0, elapsedTicks));
    this.syncCamera(elapsedTicks);
    this.renderer.render(this.scene, this.camera);
  }

  /** Current camera shake offset in scene units, zero under reduced motion. */
  shakeOffset(): ShakeOffset {
    return this.fx.shakeOffset();
  }

  /** Releases all GPU resources and listeners. */
  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    for (const slot of this.slots) {
      slot.rig.dispose();
      disposeTree(slot.shadow);
    }
    this.fx.dispose();
    this.telegraphs.dispose();
    this.arena.dispose();
    this.renderer.dispose();
  }

  /** Remembers the last two distinct states and returns the ticks elapsed since the last frame. */
  private trackState(state: MatchState, alpha: number): number {
    const restarted = this.current === null || state.tick < this.current.tick;
    if (restarted) {
      this.previous = state;
      this.current = state;
      this.renderTime = state.tick + alpha;
      this.frame = null;
      for (const slot of this.slots) slot.pose = null;
      return 0;
    }
    if (state.tick !== this.current?.tick) {
      this.previous = this.current;
      this.current = state;
    }
    const time = state.tick + alpha;
    const elapsedTicks = time - this.renderTime;
    this.renderTime = time;
    return elapsedTicks;
  }

  /** Positions, turns, poses and flashes one fighter. */
  private syncFighter(
    side: 0 | 1,
    previous: MatchState,
    state: MatchState,
    alpha: number,
    elapsedTicks: number,
  ): void {
    const slot = this.slots[side];
    const before = fighterAtRest(previous.fighters[side], previous.phase);
    const after = fighterAtRest(state.fighters[side], state.phase);
    const position = interpolatePosition(before, after, alpha);
    const target = blendPose(poseFor(before, previous.tick), poseFor(after, state.tick), alpha);
    const rate = after.action === 'ko' ? KO_POSE_RATE : POSE_RATE;
    const isFirstFrame = slot.pose === null;
    const pose =
      slot.pose === null
        ? target
        : blendPose(slot.pose, target, smoothingFactor(rate, elapsedTicks));
    slot.pose = pose;
    slot.rig.applyPose(pose);

    slot.facing = isFirstFrame
      ? after.facing
      : lerp(slot.facing, after.facing, smoothingFactor(FACING_RATE, elapsedTicks));
    slot.worldX = position.x;
    const sceneX = worldToSceneX(position.x);
    const sceneY = worldToSceneY(position.y);
    slot.rig.root.position.set(sceneX, sceneY, 0);
    slot.rig.root.rotation.y = slot.facing * (BASE_YAW + pose.bodyTurn);

    slot.flashTicksLeft = Math.max(0, slot.flashTicksLeft - elapsedTicks);
    slot.rig.setFlash((slot.flashTicksLeft / FLASH_TICKS) * FLASH_STRENGTH);
    const shieldHp = after.action === 'ko' ? 0 : after.passive.shieldHp;
    slot.rig.setShield(shieldHp / SHIELD_HP, state.tick);

    const lift = Math.min(1, sceneY / SHADOW_FADE_HEIGHT);
    const scale = lerp(1, SHADOW_MIN_SCALE, lift);
    slot.shadow.position.x = sceneX;
    slot.shadow.scale.set(scale, scale * SHADOW_DEPTH_SCALE, 1);
    slot.shadowMaterial.opacity = SHADOW_OPACITY * scale;
  }

  /** Eases the camera toward the framing of both fighters. */
  private syncCamera(elapsedTicks: number): void {
    const [first, second] = this.slots;
    const target = frameCamera(first.worldX, second.worldX, this.camera.aspect);
    const amount = smoothingFactor(CAMERA_RATE, elapsedTicks);
    const frame: CameraFrame =
      this.frame === null
        ? target
        : {
            centerX: lerp(this.frame.centerX, target.centerX, amount),
            distance: lerp(this.frame.distance, target.distance, amount),
            lookY: lerp(this.frame.lookY, target.lookY, amount),
          };
    this.frame = frame;
    const shake = this.fx.shakeOffset();
    this.camera.position.set(
      frame.centerX + shake.x,
      frame.lookY + CAMERA_TILT_HEIGHT + shake.y,
      frame.distance,
    );
    this.camera.lookAt(frame.centerX, frame.lookY, 0);
  }

  /** Matches renderer and camera to the window size. */
  private resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
}

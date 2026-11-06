/**
 * The Three.js view of a match: owns the renderer, camera, arena and two fighter rigs. Each frame
 * it interpolates between the last two simulation states, then smooths pose, facing and camera, so
 * motion is fluid at any frame rate. It only reads match state and never changes it.
 */

import * as THREE from 'three';
import { SHIELD_HP } from '../core/constants';
import type { ArenaId } from '../core/matchTypes';
import type { FighterState, FighterVisual, GameEvent, MatchPhase, MatchState } from '../core/types';
import {
  type AnimationContext,
  type AnimationFrame,
  animationFor,
  blendFrames,
  motionContext,
  motionFrame,
} from './animations';
import { type Arena, createArena } from './arena';
import { Fx, type ShakeOffset } from './fx';
import { fighterAtRest } from './poses';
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
import { createWebGlRenderer, MAX_PIXEL_RATIO, releaseWebGlRenderer } from './webgl';

const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 120;
/** Height of the camera above where it looks, in scene units, which gives the slight tilt. */
const CAMERA_TILT_HEIGHT = 0.9;
/** Share of the gap the camera closes per tick. */
const CAMERA_RATE = 0.09;
/** Share of the gap a pose closes per tick; keyed tracks already ease, so this only softens joins. */
const POSE_RATE = 0.7;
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
function roarOf(event: GameEvent): number {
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
    default:
      return 0;
  }
}

/** Per-fighter render data. */
interface FighterSlot {
  rig: FighterRig;
  shadow: THREE.Mesh;
  shadowMaterial: THREE.MeshBasicMaterial;
  frame: AnimationFrame | null;
  /** Ticks since a hit last landed, a KO began and a win began; null when none is running. */
  ages: AnimationContext;
  /** Interpolated x of the fighter, in world units. */
  worldX: number;
  facing: number;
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
  return {
    rig,
    shadow,
    shadowMaterial,
    frame: null,
    ages: { impactAge: null, koAge: null, winAge: null },
    worldX: 0,
    facing: 0,
    flashTicksLeft: 0,
  };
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

  constructor(
    canvas: HTMLCanvasElement,
    visuals: readonly [FighterVisual, FighterVisual],
    arenaId: ArenaId,
  ) {
    this.renderer = createWebGlRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEGREES, 1, CAMERA_NEAR, CAMERA_FAR);
    this.arena = createArena(arenaId);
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
    for (const event of events) {
      this.arena.roar(roarOf(event));
      this.noteAges(event);
    }
  }

  /** Draws the state; alpha is how far this frame sits between the previous and current ticks. */
  sync(state: MatchState, alpha: number): void {
    const elapsedTicks = this.trackState(state, alpha);
    const previous = this.previous ?? state;
    for (const side of FIGHTER_SIDES) this.syncFighter(side, previous, state, alpha, elapsedTicks);
    this.telegraphs.sync(state.telegraphs, state.tick + alpha);
    this.fx.update(Math.max(0, elapsedTicks));
    this.arena.update(Math.max(0, elapsedTicks), this.reducedMotion.matches);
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
    releaseWebGlRenderer(this.renderer);
  }

  /** Remembers the last two distinct states and returns the ticks elapsed since the last frame. */
  private trackState(state: MatchState, alpha: number): number {
    const restarted = this.current === null || state.tick < this.current.tick;
    if (restarted) {
      this.previous = state;
      this.current = state;
      this.renderTime = state.tick + alpha;
      this.frame = null;
      for (const slot of this.slots) {
        slot.frame = null;
        slot.ages = { impactAge: null, koAge: null, winAge: null };
      }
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
    const ages = this.agesFor(slot, after, state.phase, elapsedTicks);
    const reduced = this.reducedMotion.matches;
    const target = motionFrame(
      blendFrames(
        animationFor(before, state.defs[side], previous.tick, ages),
        animationFor(after, state.defs[side], state.tick, ages),
        alpha,
      ),
      reduced,
    );
    const isFirstFrame = slot.frame === null;
    const frame =
      slot.frame === null
        ? target
        : blendFrames(slot.frame, target, smoothingFactor(POSE_RATE, elapsedTicks));
    slot.frame = frame;
    slot.rig.applyFrame(frame, state.tick + alpha);

    slot.facing = isFirstFrame
      ? after.facing
      : lerp(slot.facing, after.facing, smoothingFactor(FACING_RATE, elapsedTicks));
    slot.worldX = position.x;
    const sceneX = worldToSceneX(position.x);
    const sceneY = worldToSceneY(position.y);
    slot.rig.root.position.set(sceneX, sceneY, 0);
    slot.rig.root.rotation.y = slot.facing * (BASE_YAW + frame.pose.bodyTurn);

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

  /** Starts the clocks an event sets off. */
  private noteAges(event: GameEvent): void {
    if (event.type === 'hit' && !event.blocked) this.slots[event.defender].ages.impactAge = 0;
    if (event.type === 'ko') this.slots[event.fighter].ages.koAge = 0;
    if (event.type === 'roundEnd' && event.winner !== null)
      this.slots[event.winner].ages.winAge = 0;
    if (event.type === 'roundStart') {
      for (const slot of this.slots) slot.ages = { impactAge: null, koAge: null, winAge: null };
    }
  }

  /** Advances a fighter's clocks and returns the context to draw this frame with. */
  private agesFor(
    slot: FighterSlot,
    fighter: FighterState,
    phase: MatchPhase,
    elapsedTicks: number,
  ): AnimationContext {
    const advance = (age: number | null): number | null =>
      age === null ? null : age + Math.max(0, elapsedTicks);
    const ages = slot.ages;
    ages.impactAge = advance(ages.impactAge);
    ages.koAge = fighter.action === 'ko' ? advance(ages.koAge) : null;
    const roundIsOver = phase === 'roundEnd' || phase === 'matchEnd';
    if (!roundIsOver) ages.winAge = null;
    if (fighter.grounded) ages.winAge = advance(ages.winAge);
    const showing = { ...ages, winAge: fighter.grounded ? ages.winAge : null };
    return motionContext(showing, this.reducedMotion.matches);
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

  /** Matches renderer and camera to the window size; redraws, as resizing blanks a paused canvas. */
  private resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.current !== null) this.renderer.render(this.scene, this.camera);
  }
}

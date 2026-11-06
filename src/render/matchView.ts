/**
 * The Three.js view of a match: owns the renderer, camera, arena and two fighter rigs. Each frame
 * it interpolates between the last two simulation states, then smooths pose, facing and camera, so
 * motion is fluid at any frame rate. It only reads match state and never changes it.
 */

import * as THREE from 'three';
import { SHIELD_HP } from '../core/constants';
import type { ArenaId } from '../core/matchTypes';
import { LASTMAN_RISE_TICKS } from '../core/modes/lastMan';
import type { FighterState, FighterVisual, GameEvent, MatchPhase, MatchState } from '../core/types';
import {
  type AnimationContext,
  animationFor,
  blendFrames,
  motionContext,
  motionFrame,
  riseKoAge,
} from './animations';
import { type Arena, createArena } from './arena';
import { stepCamera } from './cameraFollow';
import {
  type CameraPose,
  cameraPitch,
  cameraPosition,
  FrameSubjects,
  frameCamera,
  projectPoint,
  type SafeFrame,
  type SeenPoint,
  safeFrameFor,
} from './cameraFraming';
import { createSlot, type FighterSlot, roarOf, SHADOW_OPACITY } from './fighterSlots';
import { Fx, type ShakeOffset } from './fx';
import { ARENA_SHADOW_BOUNDS, buildEnvironment, LightRig, prepareRenderer } from './lighting';
import { disposeTree } from './materials';
import { ModeView } from './modeView';
import { fighterAtRest } from './poses';
import { pixelRatioFor, type QualityConfig, usesBlobShadows } from './quality';
import { activeQuality, onQualityChange } from './qualitySetting';
import { TelegraphView } from './telegraphView';
import {
  bodyYaw,
  CAMERA_FOV_DEGREES,
  FEET_RING_COLORS,
  headingOf,
  interpolatePosition,
  lerp,
  lerpAngle,
  smoothingFactor,
  worldToSceneX,
  worldToSceneY,
  worldToSceneZ,
} from './viewMath';
import { createWebGlRenderer, releaseWebGlRenderer } from './webgl';
import { XraySilhouette } from './xray';

const CAMERA_NEAR = 1;
const CAMERA_FAR = 320;
/** Three.js applies the camera's turn in this order: yaw first, then pitch. */
const CAMERA_TURN_ORDER = 'YXZ';
/** Share of the gap a pose closes per tick; keyed tracks already ease, so this only softens joins. */
const POSE_RATE = 0.7;
/** Share of the gap the turn toward a facing closes per tick. */
const FACING_RATE = 0.3;
const FLASH_TICKS = 9;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const FLASH_STRENGTH = 0.42;

/** Height above the ground at which the shadow reaches its smallest, in scene units. */
const SHADOW_FADE_HEIGHT = 2.2;
const SHADOW_MIN_SCALE = 0.6;
/** A jumping fighter's shadow keeps most of its strength, so the landing spot is clear. */
const SHADOW_MIN_OPACITY_SHARE = 0.72;

const FIGHTER_SIDES = [0, 1] as const;
/** Tags a fighter's pixels in the stencil buffer; zero means nobody. */
const STENCIL_OF_SIDE: readonly [number, number] = [1, 2];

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
  private pose: CameraPose | null = null;
  /** Everything the camera aims to show, and the part of it that must never leave the frame. */
  private readonly wanted = new FrameSubjects();
  private readonly held = new FrameSubjects();
  private readonly hasScreenKeys: boolean;
  private readonly isTouch: () => boolean;
  private safe: SafeFrame = safeFrameFor(1, 1, false);
  private readonly fx: Fx;
  private readonly telegraphs: TelegraphView;
  private readonly modeView: ModeView;
  private readonly reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
  private readonly lightRig: LightRig;
  private readonly environment: THREE.WebGLRenderTarget;
  private readonly silhouettes: [XraySilhouette, XraySilhouette];
  private readonly stopListening: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    visuals: readonly [FighterVisual, FighterVisual],
    arenaId: ArenaId,
    hasScreenKeys: boolean,
    isTouch: () => boolean = () => false,
  ) {
    this.hasScreenKeys = hasScreenKeys;
    this.isTouch = isTouch;
    const quality = activeQuality();
    this.renderer = createWebGlRenderer({ canvas, antialias: true, stencil: true });
    this.renderer.localClippingEnabled = true;
    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEGREES, 1, CAMERA_NEAR, CAMERA_FAR);
    this.camera.rotation.order = CAMERA_TURN_ORDER;
    this.arena = createArena(arenaId, quality);
    const { lights } = this.arena;
    prepareRenderer(this.renderer, lights.exposure);
    this.environment = buildEnvironment(this.renderer, lights.studio);
    this.scene.environment = this.environment.texture;
    this.scene.fog = new THREE.Fog(lights.fog.color, lights.fog.near, lights.fog.far);
    this.scene.background = this.arena.background;
    this.scene.add(this.arena.group);
    this.lightRig = new LightRig(lights, ARENA_SHADOW_BOUNDS);
    this.scene.add(this.lightRig.group);
    this.slots = [
      createSlot(this.scene, visuals[0], FEET_RING_COLORS[0]),
      createSlot(this.scene, visuals[1], FEET_RING_COLORS[1]),
    ];
    this.silhouettes = [this.silhouetteOf(0), this.silhouetteOf(1)];
    const reduceMotion = (): boolean => this.reducedMotion.matches;
    this.fx = new Fx(this.scene, {
      fighterPoint: (side) => ({ x: this.slots[side].worldX, z: this.slots[side].worldZ }),
      flash: (side) => {
        this.slots[side].flashTicksLeft = FLASH_TICKS;
      },
      reduceMotion,
    });
    this.telegraphs = new TelegraphView(this.scene, reduceMotion);
    const hands = [this.slots[0].rig.rightHand, this.slots[1].rig.rightHand] as const;
    this.modeView = new ModeView(this.scene, hands, reduceMotion);
    this.applyQuality(quality);
    this.stopListening = onQualityChange((next) => this.applyQuality(next));
    this.renderer.compile(this.scene, this.camera);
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
    this.modeView.sync(state.rules, state.tick + alpha, [
      this.slots[0].frame?.cue != null,
      this.slots[1].frame?.cue != null,
    ]);
    this.arena.update(Math.max(0, elapsedTicks), this.reducedMotion.matches);
    this.syncCamera(state, elapsedTicks);
    this.fx.update(Math.max(0, elapsedTicks), this.camera.quaternion);
    for (const silhouette of this.silhouettes) silhouette.update();
    this.renderer.render(this.scene, this.camera);
  }

  /** Current camera shake offset in scene units, zero under reduced motion. */
  shakeOffset(): ShakeOffset {
    return this.fx.shakeOffset();
  }

  /** Where each fighter's feet land on screen, from -1 to 1, for browser checks. */
  debugFeetOnScreen(): SeenPoint[] {
    const pose = this.pose;
    if (pose === null) return [];
    return this.slots.map((slot) =>
      projectPoint(
        pose,
        worldToSceneX(slot.worldX),
        0,
        worldToSceneZ(slot.worldZ),
        this.camera.aspect,
      ),
    );
  }

  /** Releases all GPU resources and listeners. */
  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.stopListening();
    this.modeView.dispose();
    for (const silhouette of this.silhouettes) silhouette.dispose();
    this.lightRig.dispose();
    this.environment.dispose();
    for (const slot of this.slots) {
      slot.rig.dispose();
      disposeTree(slot.shadow);
      disposeTree(slot.feetRing);
    }
    this.fx.dispose();
    this.telegraphs.dispose();
    this.arena.dispose();
    releaseWebGlRenderer(this.renderer);
  }

  /** Builds a fighter's silhouette and tags the fighter's pixels so the silhouette can skip them. */
  private silhouetteOf(side: 0 | 1): XraySilhouette {
    const { rig } = this.slots[side];
    const reference = STENCIL_OF_SIDE[side];
    rig.markStencil(reference);
    const color = FEET_RING_COLORS[side];
    return new XraySilhouette(this.scene, rig.root, rig.silhouette, color, reference);
  }

  /** Adopts a tier: pixels, shadows or blobs, reflections, crowd and silhouettes. */
  private applyQuality(quality: QualityConfig): void {
    this.renderer.setPixelRatio(pixelRatioFor(quality, window.devicePixelRatio));
    this.scene.environmentIntensity = this.arena.lights.env * quality.envIntensity;
    this.lightRig.applyQuality(quality);
    this.arena.applyQuality(quality);
    for (const slot of this.slots) slot.shadow.visible = usesBlobShadows(quality);
    for (const silhouette of this.silhouettes) silhouette.setEnabled(quality.xray);
    this.resize();
  }

  /** Remembers the last two distinct states and returns the ticks elapsed since the last frame. */
  private trackState(state: MatchState, alpha: number): number {
    const restarted = this.current === null || state.tick < this.current.tick;
    if (restarted) {
      this.previous = state;
      this.current = state;
      this.renderTime = state.tick + alpha;
      this.pose = null;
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
    const reduced = this.reducedMotion.matches;
    const ages = this.risingAges(state, side, this.agesFor(slot, after, state.phase, elapsedTicks));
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

    const heading = lerpAngle(
      headingOf(before.facingX, before.facingZ),
      headingOf(after.facingX, after.facingZ),
      alpha,
    );
    slot.heading = isFirstFrame
      ? heading
      : lerpAngle(slot.heading, heading, smoothingFactor(FACING_RATE, elapsedTicks));
    slot.worldX = position.x;
    slot.worldZ = position.z;
    const sceneX = worldToSceneX(position.x);
    const sceneY = worldToSceneY(position.y);
    const sceneZ = worldToSceneZ(position.z);
    slot.rig.root.position.set(sceneX, sceneY, sceneZ);
    slot.rig.root.rotation.y = bodyYaw(slot.heading, frame.pose.bodyTurn);

    slot.flashTicksLeft = Math.max(0, slot.flashTicksLeft - elapsedTicks);
    slot.rig.setFlash((slot.flashTicksLeft / FLASH_TICKS) * FLASH_STRENGTH);
    const shieldHp = after.action === 'ko' ? 0 : after.passive.shieldHp;
    slot.rig.setShield(shieldHp / SHIELD_HP, state.tick);

    const lift = Math.min(1, sceneY / SHADOW_FADE_HEIGHT);
    const scale = lerp(1, SHADOW_MIN_SCALE, lift);
    slot.shadow.position.x = sceneX;
    slot.shadow.position.z = sceneZ;
    slot.feetRing.position.x = sceneX;
    slot.feetRing.position.z = sceneZ;
    slot.shadow.scale.set(scale, scale, 1);
    slot.shadowMaterial.opacity = SHADOW_OPACITY * lerp(1, SHADOW_MIN_OPACITY_SHARE, lift);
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

  /** Plays the flop backward for a Last Man Standing fighter getting up; holds still under reduced motion. */
  private risingAges(state: MatchState, side: 0 | 1, ages: AnimationContext): AnimationContext {
    const { rules } = state;
    if (rules.kind !== 'lastman' || this.reducedMotion.matches) return ages;
    const { riseTicks } = rules.sides[side];
    if (riseTicks === 0) return ages;
    return { ...ages, koAge: riseKoAge(riseTicks, LASTMAN_RISE_TICKS) };
  }

  /** Eases the camera toward the framing of the fighters and live zones, then holds them in it. */
  private syncCamera(state: MatchState, elapsedTicks: number): void {
    const { wanted, held } = this;
    wanted.clear();
    held.clear();
    for (const slot of this.slots) {
      const sceneX = worldToSceneX(slot.worldX);
      const sceneZ = worldToSceneZ(slot.worldZ);
      wanted.addFighter(sceneX, sceneZ);
      held.addFighter(sceneX, sceneZ);
    }
    for (const telegraph of state.telegraphs) {
      wanted.addZone(telegraph);
      if (state.tick >= telegraph.activeTick) held.addZone(telegraph);
    }
    this.modeView.frame(state.rules, wanted, state.fighters);
    const { aspect } = this.camera;
    const target = frameCamera(wanted, aspect, this.safe);
    if (this.pose === null) {
      this.pose = target;
    } else {
      stepCamera(this.pose, target, held, aspect, this.safe, elapsedTicks, {
        zonesLive: state.telegraphs.length > 0,
        reduced: this.reducedMotion.matches,
      });
    }
    const position = cameraPosition(this.pose);
    const shake = this.fx.shakeOffset();
    this.camera.position.set(position.x + shake.x, position.y + shake.y, position.z);
    this.camera.rotation.set(cameraPitch(), this.pose.yaw, 0);
    this.camera.updateMatrixWorld();
  }

  /** Re-reads the window and the control layout, for when touch controls appear or go. */
  relayout(): void {
    this.resize();
  }

  /** Matches renderer and camera to the window size; redraws, as resizing blanks a paused canvas. */
  private resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.safe = safeFrameFor(width, height, this.hasScreenKeys, this.isTouch());
    if (this.current !== null) this.renderer.render(this.scene, this.camera);
  }
}

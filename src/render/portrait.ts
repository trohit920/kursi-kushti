/**
 * Live 3D fighters for the menus: the page's renderer draws up to two fighters, each on a little podium,
 * over a transparent canvas that sits behind a screen's type. The loop runs only while the stage is on
 * a screen, and under reduced motion it draws once per change instead of animating.
 */

import * as THREE from 'three';
import { createFighter } from '../core/rounds';
import type { FighterDef, FighterState } from '../core/types';
import {
  type AnimationContext,
  animationFor,
  motionContext,
  motionFrame,
  RESTING_CONTEXT,
} from './animations';
import { loadedAvatar, pendingAvatar } from './avatarLoader';
import { createFighterRig } from './fighterRigs';
import { buildHeadsAhead, openHeadsAhead } from './headsAhead';
import { LightRig, type StageLights } from './lighting';
import { disposeTree } from './materials';
import { pixelRatioFor, type QualityConfig } from './quality';
import { activeQuality, onQualityChange } from './qualitySetting';
import type { RendererHost } from './rendererHost';
import type { FighterRig } from './rig';
import { stageFraming } from './stageFraming';
import { liveViewport, onViewportChange } from './viewportWatch';
import { PROMPT_PACING, type WarmPacing, warmScene } from './warmScene';

const CAMERA_FOV_DEGREES = 24;
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 60;
const CAMERA_TILT_HEIGHT = 0.5;
const HALF = 0.5;
const HALF_TURN_DEGREES = 180;
/** Yaw of a fighter from facing the camera toward the other side, in radians. */
const FIGHTER_YAW = 0.5;
/** Yaw of a knocked-out fighter, so the body lies along the screen and reads as flat on the floor. */
const KNOCKED_OUT_YAW = 1.3;
/** Shift of a knocked-out fighter away from the head, which centres the body on the podium. */
const KNOCKED_OUT_CENTERING = 0.62;
const TICKS_PER_MS = 0.06;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const PODIUM_RADIUS = 0.82;
const PODIUM_HEIGHT = 0.28;
const PODIUM_SEGMENTS = 40;
const PODIUM_DEPTH_OFFSET = 0.1;
const PODIUM_COLORS: readonly [number, number] = [0xffbe2e, 0xd6287f];
const PODIUM_ROUGHNESS = 0.4;
const PODIUM_METALNESS = 0.1;

/** A soft, neutral photo-studio light, so a figure's colours read as they are. */
const STAGE_LIGHTS: StageLights = {
  skyColor: 0xfff4e6,
  groundColor: 0x6a4a8a,
  fill: 1.1,
  keyColor: 0xfff4e6,
  key: 2.9,
  keyPosition: [2.5, 6, 6],
  rimColor: 0xcfd6ff,
  rim: 2,
  rimPosition: [-5, 4, -7],
  env: 0.9,
  exposure: 1.05,
  studio: {
    zenith: 0x3c2f58,
    horizon: 0x8a7a98,
    nadir: 0x2a2036,
    panels: [
      { position: [-14, 14, 14], size: [12, 12], color: 0xfff2e0, strength: 7 },
      { position: [16, 8, 12], size: [6, 12], color: 0xd8e2ff, strength: 3 },
    ],
  },
};
/** The fighter who stands in while the stage's programs are prepared. */
export const STAGE_SAMPLE_FIGHTER = 'mody';
/** The stage's surroundings, whose reflection map is filtered ahead of time. */
export const STAGE_STUDIO = STAGE_LIGHTS.studio;
/** What can cast a shadow on the podiums: both slots, at any anchor. */
const STAGE_SHADOW_BOUNDS = { min: [-7, -0.3, -2.5], max: [7, 4.6, 2.5] } as const;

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
  def: FighterDef;
  mood: StageMood;
  /** Stage time at which the slot was filled, in ticks; null until the first frame draws it. */
  shownAtTick: number | null;
  /** Whether the slot already waits for this fighter's model, to swap it in once. */
  awaitingModel: boolean;
}

/** Animation context of a mood some ticks after the fighter appeared. */
function contextOf(mood: StageMood, age: number): AnimationContext {
  if (mood === 'winner') return { ...RESTING_CONTEXT, winAge: age };
  if (mood === 'knockedOut') return { ...RESTING_CONTEXT, koAge: age };
  return RESTING_CONTEXT;
}

/** Builds a podium standing with its top at floor level. */
function createPodium(color: number): THREE.Mesh {
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(PODIUM_RADIUS, PODIUM_RADIUS, PODIUM_HEIGHT, PODIUM_SEGMENTS),
    new THREE.MeshStandardMaterial({
      color,
      roughness: PODIUM_ROUGHNESS,
      metalness: PODIUM_METALNESS,
    }),
  );
  body.receiveShadow = true;
  body.position.set(0, -PODIUM_HEIGHT * HALF, -PODIUM_DEPTH_OFFSET);
  return body;
}

let stageWarming: Promise<void> | null = null;

/**
 * Gets a stage's programs ready the first time only, with and without shadows so any tier finds them,
 * and the first screen never waits on a link. A failed try is forgotten, so the next stage tries again.
 */
export function warmStageOnce(
  stage: PortraitStage,
  def: FighterDef,
  pacing: WarmPacing = PROMPT_PACING,
): Promise<void> {
  stageWarming ??= stage.warm(def, pacing).catch((error: unknown) => {
    stageWarming = null;
    throw error;
  });
  return stageWarming;
}

/** Draws the fighters of a menu screen. */
export class PortraitStage {
  readonly renderer: THREE.WebGLRenderer;
  private readonly host: RendererHost;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(
    CAMERA_FOV_DEGREES,
    1,
    CAMERA_NEAR,
    CAMERA_FAR,
  );
  private readonly lightRig = new LightRig(STAGE_LIGHTS, STAGE_SHADOW_BOUNDS);
  private readonly stopListening: () => void;
  private readonly stopWatchingContext: () => void;
  private readonly stopWatchingDraws: () => void;
  private readonly stopWatchingViewport: () => void;
  private readonly podiums: [THREE.Mesh, THREE.Mesh];
  private readonly fighters: [StageFighter | null, StageFighter | null] = [null, null];
  private readonly reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
  private readonly onResize = (): void => this.resize();
  private anchors: StageAnchors = [0, 0];
  private frameHandle: number | null = null;
  private attached = false;
  private disposed = false;

  constructor(host: RendererHost) {
    this.host = host;
    this.renderer = host.renderer;
    this.scene.environment = host.environmentOf(STAGE_LIGHTS.studio);
    this.stopWatchingContext = host.onContextRestored(() => {
      this.scene.environment = host.environmentOf(STAGE_LIGHTS.studio);
      this.scheduleFrame();
    });
    this.stopWatchingDraws = host.onCanvasDisturbed(() => this.scheduleFrame());
    this.podiums = [createPodium(PODIUM_COLORS[0]), createPodium(PODIUM_COLORS[1])];
    this.scene.add(this.lightRig.group, ...this.podiums);
    this.applyQuality(activeQuality());
    this.stopListening = onQualityChange((next) => this.applyQuality(next));
    this.stopWatchingViewport = onViewportChange(this.onResize);
  }

  /** Moves the canvas into a screen, behind its type. */
  attachTo(parent: HTMLElement): void {
    this.attached = true;
    this.host.showForStage(parent, STAGE_LIGHTS.exposure);
    this.resize();
    this.scheduleFrame();
  }

  /** Gets every program of the stage ready with a fighter on it, before any screen needs it. */
  async warm(def: FighterDef, pacing: WarmPacing): Promise<void> {
    const wanted = this.fighters[0];
    this.show(0, def);
    try {
      await warmScene(this.host, this.scene, this.camera, this.lightRig, pacing);
    } finally {
      this.show(0, wanted?.def ?? null, wanted?.mood);
      openHeadsAhead();
    }
  }

  /** Sets where the two slots stand. */
  setAnchors(anchors: StageAnchors): void {
    this.anchors = anchors;
    this.resize();
  }

  /** Puts a fighter on a slot's podium in a mood, or clears the slot with null. */
  show(side: 0 | 1, def: FighterDef | null, mood: StageMood = 'ready'): void {
    const current = this.fighters[side];
    if (current !== null) {
      this.scene.remove(current.rig.root);
      current.rig.dispose();
      this.fighters[side] = null;
    }
    if (def !== null) {
      buildHeadsAhead(def.id);
      const rig = createFighterRig(def.id, def.visual);
      const state = createFighter(def, WORLD_X, side === 0 ? 1 : -1);
      if (mood === 'knockedOut') state.action = 'ko';
      this.scene.add(rig.root);
      this.fighters[side] = { rig, state, def, mood, shownAtTick: null, awaitingModel: false };
      this.upgradeWhenModelArrives(side);
    }
    this.placeSlots();
    this.scheduleFrame();
  }

  /** A fighter's model has just been asked for; a slot showing its built figure swaps once it arrives. */
  watchModel(fighterId: string): void {
    for (const side of SIDES) {
      if (this.fighters[side]?.def.id === fighterId) this.upgradeWhenModelArrives(side);
    }
  }

  /**
   * Swaps a built figure for the fighter's model when a model asked for elsewhere arrives, if the slot
   * still shows that fighter. The stage never asks for a model itself; select asks after a dwell.
   */
  private upgradeWhenModelArrives(side: 0 | 1): void {
    const fighter = this.fighters[side];
    if (fighter === null || fighter.awaitingModel || loadedAvatar(fighter.def.id) !== null) return;
    const pending = pendingAvatar(fighter.def.id);
    if (pending === null) return;
    fighter.awaitingModel = true;
    pending.then((asset) => {
      if (this.disposed || asset === null || this.fighters[side] !== fighter) return;
      this.show(side, fighter.def, fighter.mood);
    });
  }

  /** Stops drawing, frees every fighter and hands the canvas back; the renderer lives on. */
  dispose(): void {
    this.disposed = true;
    if (this.frameHandle !== null) cancelAnimationFrame(this.frameHandle);
    this.frameHandle = null;
    this.stopWatchingViewport();
    this.stopListening();
    this.stopWatchingContext();
    this.stopWatchingDraws();
    for (const side of SIDES) this.fighters[side]?.rig.dispose();
    for (const podium of this.podiums) disposeTree(podium);
    this.lightRig.dispose();
    if (this.attached) this.host.withdraw();
  }

  /** Adopts a tier's pixels, shadows and reflections. */
  private applyQuality(quality: QualityConfig): void {
    this.scene.environmentIntensity = STAGE_LIGHTS.env * quality.envIntensity;
    this.lightRig.applyQuality(quality);
    this.resize();
  }

  /** Asks for a frame unless one is already waiting. */
  private scheduleFrame(): void {
    if (this.attached && this.frameHandle === null)
      this.frameHandle = requestAnimationFrame(this.onFrame);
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
      const ages = contextOf(fighter.mood, tick - fighter.shownAtTick);
      const frame = animationFor(fighter.state, fighter.def, tick, motionContext(ages, reduced));
      fighter.rig.applyFrame(motionFrame(frame, reduced), tick);
    }
    this.renderer.render(this.scene, this.camera);
    if (!reduced) this.scheduleFrame();
  };

  /** Stands each fighter and podium at its anchor, turned toward the middle of the pair. */
  private placeSlots(): void {
    const { visibleHeight, anchors } = stageFraming(this.camera.aspect, this.anchors);
    const halfWidth = visibleHeight * HALF * this.camera.aspect;
    for (const side of SIDES) {
      const x = anchors[side] * halfWidth;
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
    const { width, height } = liveViewport();
    if (this.attached) {
      this.host.fit(width, height, pixelRatioFor(activeQuality(), window.devicePixelRatio));
    }
    this.camera.aspect = width / height;
    const { visibleHeight, groundFraction } = stageFraming(this.camera.aspect, this.anchors);
    const halfAngle = (CAMERA_FOV_DEGREES * Math.PI) / (2 * HALF_TURN_DEGREES);
    const distance = visibleHeight / (2 * Math.tan(halfAngle));
    const lookY = visibleHeight * (HALF - groundFraction);
    this.camera.position.set(0, lookY + CAMERA_TILT_HEIGHT, distance);
    this.camera.lookAt(0, lookY, 0);
    this.camera.updateProjectionMatrix();
    this.placeSlots();
    this.scheduleFrame();
  }
}

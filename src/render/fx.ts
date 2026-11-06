/**
 * Combat effects: spark bursts, expanding rings and camera shake, driven by game events. Sparks
 * share one instanced mesh, so a full burst is one draw call, and rings come from a fixed pool, so a
 * long match allocates and leaks nothing. Events are consumed per simulation step; update() then
 * advances the effects once per frame. Under reduced motion rings stay small and nothing shakes.
 */

import * as THREE from 'three';
import type { GameEvent } from '../core/types';
import { type FxAnchor, type FxPlan, fxPlanFor } from './fxPlan';
import { overlayMaterial } from './materials';
import { worldToSceneX, worldToSceneY, worldToSceneZ } from './viewMath';

const PARTICLE_POOL = 96;
const RING_POOL = 8;
const SPARK_LENGTH = 0.3;
const SPARK_THICKNESS = 0.07;
const SPARK_LIFE_TICKS = 22;
const SPARK_SPEED = 0.16;
const SPARK_SPEED_VARIATION = 0.6;
const SPARK_GRAVITY = 0.006;
const SPEED_STEPS = 5;
const GOLDEN_ANGLE = 2.399963;
/** Effects draw over everything else, whatever stands in front of them. */
const FX_RENDER_ORDER = 10;
const RING_LIFE_TICKS = 24;
const RING_INNER = 0.86;
const RING_SEGMENTS = 40;
const RING_START_SCALE = 0.2;
const SHAKE_TICKS = 14;
const SHAKE_FREQUENCY_X = 2.3;
const SHAKE_FREQUENCY_Y = 3.1;
const FIGHTER_CHEST_Y = 110;
const FADE_START = 0.5;
/** Largest ring radius under reduced motion, in scene units. */
const REDUCED_RING_SIZE = 0.9;

/** One pooled spark; it shrinks away, as instances share one opacity. */
interface Spark {
  position: THREE.Vector3;
  angle: number;
  velocityX: number;
  velocityY: number;
  ticksLeft: number;
}

/** One pooled expanding ring. */
interface Ring {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  size: number;
  ticksLeft: number;
}

/** What Fx needs from the rest of the view. */
export interface FxHooks {
  /** Where a fighter currently stands, in world units. */
  fighterPoint(side: 0 | 1): { x: number; z: number };
  /** Lights a fighter's body for a moment. */
  flash(side: 0 | 1): void;
  /** True when the player prefers reduced motion: no shake and no body flashes. */
  reduceMotion(): boolean;
}

/** Offset to add to the camera position, in scene units. */
export interface ShakeOffset {
  x: number;
  y: number;
}

/** Pooled combat effects added to a scene. */
export class Fx {
  private readonly group = new THREE.Group();
  private readonly sparks: Spark[] = [];
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparkTransform = new THREE.Object3D();
  private readonly sparkTurn = new THREE.Quaternion();
  private readonly viewAxis = new THREE.Vector3(0, 0, 1);
  private readonly tint = new THREE.Color();
  private readonly rings: Ring[] = [];
  private readonly sparkGeometry = new THREE.PlaneGeometry(SPARK_LENGTH, SPARK_THICKNESS);
  private readonly ringGeometry = new THREE.RingGeometry(RING_INNER, 1, RING_SEGMENTS);
  private readonly hooks: FxHooks;
  private shakeStrength = 0;
  private shakeTicksLeft = 0;
  private clockTicks = 0;
  private spawnCount = 0;
  /** Reused every frame; read it before the next call. */
  private readonly shake: ShakeOffset = { x: 0, y: 0 };

  constructor(scene: THREE.Scene, hooks: FxHooks) {
    this.hooks = hooks;
    this.sparkMesh = new THREE.InstancedMesh(
      this.sparkGeometry,
      overlayMaterial({ transparent: true, depthWrite: false, depthTest: false }),
      PARTICLE_POOL,
    );
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.renderOrder = FX_RENDER_ORDER;
    this.sparkMesh.visible = false;
    this.group.add(this.sparkMesh);
    for (let i = 0; i < PARTICLE_POOL; i++) {
      this.sparks.push({
        position: new THREE.Vector3(),
        angle: 0,
        velocityX: 0,
        velocityY: 0,
        ticksLeft: 0,
      });
      this.sparkMesh.setColorAt(i, this.tint.set(0xffffff));
    }
    for (let i = 0; i < RING_POOL; i++) this.rings.push(this.createRing());
    scene.add(this.group);
  }

  /** Reacts to the events of one simulation step. */
  consume(events: readonly GameEvent[]): void {
    for (const event of events) {
      const plan = fxPlanFor(event);
      if (plan !== null) this.run(plan);
    }
  }

  /** Advances sparks, rings and shake by the ticks since the last frame; all face the viewer. */
  update(elapsedTicks: number, view: THREE.Quaternion): void {
    this.clockTicks += elapsedTicks;
    this.shakeTicksLeft = Math.max(0, this.shakeTicksLeft - elapsedTicks);
    let anyLive = false;
    for (let index = 0; index < this.sparks.length; index++) {
      const spark = this.sparks[index];
      if (spark === undefined) continue;
      anyLive ||= spark.ticksLeft > 0;
      this.advanceSpark(spark, index, elapsedTicks, view);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.sparkMesh.visible = anyLive;
    for (const ring of this.rings) {
      this.advanceRing(ring, elapsedTicks);
      ring.mesh.quaternion.copy(view);
    }
  }

  /** Current camera shake offset; zero when idle or when reduced motion is on. Reused each call. */
  shakeOffset(): Readonly<ShakeOffset> {
    const { shake } = this;
    if (this.shakeTicksLeft <= 0 || this.hooks.reduceMotion()) {
      shake.x = 0;
      shake.y = 0;
      return shake;
    }
    const amount = this.shakeStrength * (this.shakeTicksLeft / SHAKE_TICKS);
    shake.x = Math.sin(this.clockTicks * SHAKE_FREQUENCY_X) * amount;
    shake.y = Math.cos(this.clockTicks * SHAKE_FREQUENCY_Y) * amount;
    return shake;
  }

  /** Number of sparks and rings currently visible, for diagnostics. */
  liveCount(): number {
    return (
      this.sparks.filter((spark) => spark.ticksLeft > 0).length +
      this.rings.filter((ring) => ring.mesh.visible).length
    );
  }

  /** Releases every pooled geometry and material. */
  dispose(): void {
    (this.sparkMesh.material as THREE.Material).dispose();
    this.sparkMesh.dispose();
    for (const ring of this.rings) ring.material.dispose();
    this.sparkGeometry.dispose();
    this.ringGeometry.dispose();
    this.group.removeFromParent();
  }

  /** Carries out one plan: sparks, ring, shake and flash. */
  private run(plan: FxPlan): void {
    const point = this.pointOf(plan.anchor);
    for (let i = 0; i < plan.particles; i++) this.spawnSpark(point, plan.color);
    if (plan.ring !== null) {
      const size = this.hooks.reduceMotion()
        ? Math.min(plan.ring.size, REDUCED_RING_SIZE)
        : plan.ring.size;
      this.spawnRing(point, plan.ring.color, size);
    }
    if (plan.shake > this.shakeStrength * (this.shakeTicksLeft / SHAKE_TICKS)) {
      this.shakeStrength = plan.shake;
      this.shakeTicksLeft = SHAKE_TICKS;
    }
    if (plan.flashDefender !== null && !this.hooks.reduceMotion()) {
      this.hooks.flash(plan.flashDefender);
    }
  }

  /** Scene position of an anchor. */
  private pointOf(anchor: FxAnchor): THREE.Vector3 {
    if ('fighter' in anchor) {
      const { x, z } = this.hooks.fighterPoint(anchor.fighter);
      return new THREE.Vector3(worldToSceneX(x), worldToSceneY(FIGHTER_CHEST_Y), worldToSceneZ(z));
    }
    const { x, y, z } = anchor.world;
    return new THREE.Vector3(worldToSceneX(x), worldToSceneY(y), worldToSceneZ(z));
  }

  /** Builds one hidden ring. */
  private createRing(): Ring {
    const material = overlayMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.ringGeometry, material);
    mesh.visible = false;
    mesh.renderOrder = FX_RENDER_ORDER;
    this.group.add(mesh);
    return { mesh, material, size: 1, ticksLeft: 0 };
  }

  /** Starts a spark from a free pool slot, fanning out by a fixed angle sequence (no randomness). */
  private spawnSpark(point: THREE.Vector3, color: number): void {
    const index = this.sparks.findIndex((candidate) => candidate.ticksLeft <= 0);
    const spark = this.sparks[index];
    if (spark === undefined) return;
    this.spawnCount += 1;
    const angle = this.spawnCount * GOLDEN_ANGLE;
    const speed =
      SPARK_SPEED * (1 - SPARK_SPEED_VARIATION * ((this.spawnCount % SPEED_STEPS) / SPEED_STEPS));
    spark.velocityX = Math.cos(angle) * speed;
    spark.velocityY = Math.sin(angle) * speed;
    spark.ticksLeft = SPARK_LIFE_TICKS;
    spark.angle = angle;
    spark.position.copy(point);
    this.sparkMesh.setColorAt(index, this.tint.setHex(color));
    if (this.sparkMesh.instanceColor !== null) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  /** Starts a ring from a free pool slot. */
  private spawnRing(point: THREE.Vector3, color: number, size: number): void {
    const ring = this.rings.find((candidate) => candidate.ticksLeft <= 0);
    if (ring === undefined) return;
    ring.size = size;
    ring.ticksLeft = RING_LIFE_TICKS;
    ring.material.color.setHex(color);
    ring.mesh.position.copy(point);
    ring.mesh.scale.setScalar(RING_START_SCALE);
    ring.mesh.visible = true;
  }

  /** Moves, shrinks and retires one spark. */
  private advanceSpark(
    spark: Spark,
    index: number,
    elapsedTicks: number,
    view: THREE.Quaternion,
  ): void {
    const transform = this.sparkTransform;
    if (spark.ticksLeft > 0) {
      spark.ticksLeft = Math.max(0, spark.ticksLeft - elapsedTicks);
      spark.velocityY -= SPARK_GRAVITY * elapsedTicks;
      spark.position.x += spark.velocityX * elapsedTicks;
      spark.position.y += spark.velocityY * elapsedTicks;
    }
    transform.position.copy(spark.position);
    this.sparkTurn.setFromAxisAngle(this.viewAxis, spark.angle);
    transform.quaternion.copy(view).multiply(this.sparkTurn);
    const life = spark.ticksLeft / SPARK_LIFE_TICKS;
    transform.scale.setScalar(Math.min(1, life / FADE_START));
    transform.updateMatrix();
    this.sparkMesh.setMatrixAt(index, transform.matrix);
  }

  /** Grows, fades and retires one ring. */
  private advanceRing(ring: Ring, elapsedTicks: number): void {
    if (ring.ticksLeft <= 0) return;
    ring.ticksLeft -= elapsedTicks;
    if (ring.ticksLeft <= 0) {
      ring.ticksLeft = 0;
      ring.mesh.visible = false;
      return;
    }
    const age = 1 - ring.ticksLeft / RING_LIFE_TICKS;
    const eased = 1 - (1 - age) ** 2;
    ring.mesh.scale.setScalar(RING_START_SCALE + (ring.size - RING_START_SCALE) * eased);
    ring.material.opacity = 1 - age;
  }
}

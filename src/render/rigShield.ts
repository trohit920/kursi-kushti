/**
 * The visible Firewall Patch bubble around a fighter: a faint shell with a wireframe over it, built
 * hidden and shown at a strength that follows what is left of the shield, with a slow shimmer.
 */

import * as THREE from 'three';
import { overlayMaterial } from './materials';

const SHIELD_COLOR = 0x5bc4ff;
const SHIELD_CENTER_Y = 0.95;
const SHIELD_RADIUS = 1.15;
const SHIELD_WIDTH_SCALE = 0.78;
const SHIELD_SEGMENTS = 14;
const SHIELD_ROWS = 10;
const SHIELD_SHELL_OPACITY = 0.14;
const SHIELD_WIRE_OPACITY = 0.3;
const SHIELD_SHIMMER_RATE = 0.12;
const SHIELD_SHIMMER_DEPTH = 0.3;
const SHIELD_TURN_RATE = 0.01;

/** The visible Firewall Patch bubble: a faint shell with a wireframe over it. */
export interface ShieldParts {
  group: THREE.Group;
  shell: THREE.MeshBasicMaterial;
  wire: THREE.MeshBasicMaterial;
}

/** Builds the hidden shield bubble around a fighter. */
export function buildShield(): ShieldParts {
  const geometry = new THREE.SphereGeometry(SHIELD_RADIUS, SHIELD_SEGMENTS, SHIELD_ROWS);
  const shell = overlayMaterial({
    color: SHIELD_COLOR,
    transparent: true,
    opacity: SHIELD_SHELL_OPACITY,
    depthWrite: false,
  });
  const wire = overlayMaterial({
    color: SHIELD_COLOR,
    transparent: true,
    opacity: SHIELD_WIRE_OPACITY,
    wireframe: true,
    depthWrite: false,
  });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry, shell), new THREE.Mesh(geometry, wire));
  group.scale.x = SHIELD_WIDTH_SCALE;
  group.scale.z = SHIELD_WIDTH_SCALE;
  group.position.y = SHIELD_CENTER_Y;
  group.visible = false;
  return { group, shell, wire };
}

/** Shows a shield: 0 hides it, 1 is a full shield. Tick animates its shimmer. */
export function showShield(shield: ShieldParts, fraction: number, tick: number): void {
  shield.group.visible = fraction > 0;
  if (fraction <= 0) return;
  const shimmer = 1 + SHIELD_SHIMMER_DEPTH * Math.sin(tick * SHIELD_SHIMMER_RATE);
  shield.shell.opacity = SHIELD_SHELL_OPACITY * fraction * shimmer;
  shield.wire.opacity = SHIELD_WIRE_OPACITY * fraction * shimmer;
  shield.group.rotation.y = tick * SHIELD_TURN_RATE;
}

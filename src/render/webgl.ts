/**
 * Creating and releasing WebGL renderers. Browsers allow only a few live contexts, so a renderer that
 * is finished with gives its context back at once rather than waiting for garbage collection.
 */

import * as THREE from 'three';

/** Longest device pixel ratio a renderer uses, to protect fill rate on high-density screens. */
export const MAX_PIXEL_RATIO = 2;

const CONTEXT_LOSS_EXTENSION = 'WEBGL_lose_context';

/** Raised when the browser cannot provide the WebGL the game needs. */
export class WebGlUnavailableError extends Error {
  constructor() {
    super('WebGL is not available.');
    this.name = 'WebGlUnavailableError';
  }
}

/** Whether this browser can create a WebGL2 context; the probe context is released straight away. */
export function webGlAvailable(): boolean {
  const context = document.createElement('canvas').getContext('webgl2');
  if (context === null) return false;
  context.getExtension(CONTEXT_LOSS_EXTENSION)?.loseContext();
  return true;
}

/** Creates a renderer, turning any context failure into the domain error. */
export function createWebGlRenderer(
  parameters: THREE.WebGLRendererParameters,
): THREE.WebGLRenderer {
  try {
    return new THREE.WebGLRenderer(parameters);
  } catch {
    throw new WebGlUnavailableError();
  }
}

/** Frees a renderer's GPU resources and gives its WebGL context back to the browser. */
export function releaseWebGlRenderer(renderer: THREE.WebGLRenderer): void {
  renderer.dispose();
  renderer.forceContextLoss();
}

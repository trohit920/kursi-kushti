/**
 * Creating the WebGL renderer. Shader error checks stay on in development only: in production they make
 * the first use of every program wait on its link, which is most of a cold match start.
 */

import * as THREE from 'three';
import { WebGlUnavailableError } from './webglError';

/** Creates a renderer, turning any context failure into the domain error. */
export function createWebGlRenderer(
  parameters: THREE.WebGLRendererParameters,
): THREE.WebGLRenderer {
  try {
    const renderer = new THREE.WebGLRenderer(parameters);
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    return renderer;
  } catch {
    throw new WebGlUnavailableError();
  }
}

/**
 * Creating the WebGL renderer. Shader error checks stay on in development only: in production they make
 * the first use of every program wait on its link, which is most of a cold match start. Under ?diag=1
 * they stay on here too, and report to the on-screen panel.
 */

import * as THREE from 'three';
import { diagnosticsWanted, reportFailure } from '../bootReport';
import { WebGlUnavailableError } from './webglError';

/** Most characters of a driver's shader log kept for the panel. */
const SHADER_LOG_CHARS = 400;
const SHADER_FAILED_SENTENCE = 'A graphics shader did not build on this device.';

/** What a driver said about a shader that failed. */
class ShaderLinkDetail extends Error {
  constructor(log: string) {
    super(log);
    this.name = 'ShaderLinkError';
  }
}

/** Under ?diag=1, puts the first shader that fails on the on-screen panel. */
function reportShaderError(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  vertex: WebGLShader,
  fragment: WebGLShader,
): void {
  const logs = [
    gl.getProgramInfoLog(program),
    gl.getShaderInfoLog(vertex),
    gl.getShaderInfoLog(fragment),
  ];
  const detail = logs.filter(Boolean).join(' ').slice(0, SHADER_LOG_CHARS);
  reportFailure('shader', new ShaderLinkDetail(detail), SHADER_FAILED_SENTENCE);
}

/** Creates a renderer, turning any context failure into the domain error. */
export function createWebGlRenderer(
  parameters: THREE.WebGLRendererParameters,
): THREE.WebGLRenderer {
  try {
    const renderer = new THREE.WebGLRenderer(parameters);
    renderer.debug.checkShaderErrors = import.meta.env.DEV || diagnosticsWanted();
    if (diagnosticsWanted()) renderer.debug.onShaderError = reportShaderError;
    return renderer;
  } catch {
    throw new WebGlUnavailableError();
  }
}

/**
 * The error for a browser that cannot run the game's graphics. It stays free of Three.js, so the menus
 * can name it before the 3D half has loaded.
 */

/** Raised when the browser cannot provide the WebGL the game needs. */
export class WebGlUnavailableError extends Error {
  constructor() {
    super('WebGL is not available.');
    this.name = 'WebGlUnavailableError';
  }
}

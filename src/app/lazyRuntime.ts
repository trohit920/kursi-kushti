/**
 * Loads the game's heavy half once, on first need, and remembers it. A dynamic import is what makes the
 * bundler split it off, so the title screen loads only menus and rules. Chromium did not recover from a failed load without a
 * page reload when checked, so the failure message asks for one.
 */

/** The heavy half of the game. */
export type GameRuntime = typeof import('./gameRuntime');

/** Raised when the game's 3D files could not be fetched. */
export class RuntimeLoadError extends Error {
  constructor() {
    super('The game files could not be loaded.');
    this.name = 'RuntimeLoadError';
  }
}

/** Raised when the game's 3D files arrived and the browser could not read them; a reload cannot help. */
export class RuntimeUnsupportedError extends Error {
  constructor() {
    super('This browser could not read the game files.');
    this.name = 'RuntimeUnsupportedError';
  }
}

let loading: Promise<GameRuntime> | null = null;
let loaded: GameRuntime | null = null;

/** Loads the heavy half, once. */
export function loadRuntime(): Promise<GameRuntime> {
  loading ??= import('./gameRuntime').then(
    (runtime) => {
      loaded = runtime;
      return runtime;
    },
    (cause: unknown) => {
      loading = null;
      if (cause instanceof SyntaxError) throw new RuntimeUnsupportedError();
      throw new RuntimeLoadError();
    },
  );
  return loading;
}

/** The heavy half if it has loaded already; null otherwise. */
export function runtimeIfLoaded(): GameRuntime | null {
  return loaded;
}

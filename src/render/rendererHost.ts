/**
 * The one WebGL renderer of the page's life. Stage, select, results and match all borrow it in turn, so
 * no screen ever makes or loses a context, and programs, uploads and reflection maps are paid for once.
 * It also keeps programs alive once compiled, and knows when the browser takes the context away.
 */

import * as THREE from 'three';
import { buildEnvironment, type EnvStudio, prepareRenderer } from './lighting';
import { beamMaterial } from './materials';
import { createWebGlRenderer } from './webgl';

const STAGE_CANVAS_ID = 'stage';
const PORTRAIT_CLASS = 'portrait-stage';
/** Longest wait for programs to link, in ms; past it the first draw simply waits instead. */
const PROGRAM_WAIT_MS = 6000;
const PROGRAM_POLL_MS = 4;
/** Longest wait for the graphics card to catch up, in ms. */
const GPU_WAIT_MS = 400;
const GPU_POLL_MS = 2;
const DEFAULT_EXPOSURE = 1;

/** The parts of a Three.js program used here; a test holds this to the installed Three.js. */
export interface LiveProgram {
  usedTimes: number;
  program?: WebGLProgram;
  isReady?(): boolean;
}

/** Raised when a shader will not link on this device. */
export class ShaderLinkError extends Error {
  constructor() {
    super('A graphics shader did not link.');
    this.name = 'ShaderLinkError';
  }
}

/** Whether a program has linked; without the method it counts as ready, and its first use just waits. */
export function programLinkDone(program: Pick<LiveProgram, 'isReady'>): boolean {
  return typeof program.isReady === 'function' ? program.isReady() : true;
}

/** Hears the browser taking the context away and giving it back. */
export interface ContextWatcher {
  lost(): void;
  restored(): void;
}

let watcher: ContextWatcher | null = null;
let host: RendererHost | null = null;

/** Says who to tell when the context goes or comes back. */
export function watchContext(next: ContextWatcher): void {
  watcher = next;
}

/** Calls back after a real delay. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Owns the renderer and its canvas. */
export class RendererHost {
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas = document.createElement('canvas');
  private readonly environments = new Map<EnvStudio, THREE.WebGLRenderTarget>();
  private readonly restoreListeners = new Set<() => void>();
  private readonly pinned = new WeakSet<object>();
  private readonly verified = new WeakSet<object>();
  private readonly disturbListeners = new Set<() => void>();
  private readonly size = new THREE.Vector2();
  private generator: THREE.PMREMGenerator | null = null;
  private generatorWarm = false;
  private lost = false;

  constructor() {
    this.canvas.setAttribute('aria-hidden', 'true');
    this.renderer = createWebGlRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      stencil: true,
    });
    this.renderer.setClearColor(0, 0);
    this.renderer.localClippingEnabled = true;
    prepareRenderer(this.renderer, DEFAULT_EXPOSURE);
    this.pinBeamShader();
    this.canvas.addEventListener('webglcontextlost', this.onLost);
    this.canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  /** Whether the browser has the context just now. */
  isLost(): boolean {
    return this.lost;
  }

  /** Calls back after the context returns, when everything on the card must be made again. */
  onContextRestored(listener: () => void): () => void {
    this.restoreListeners.add(listener);
    return () => {
      this.restoreListeners.delete(listener);
    };
  }

  /** Puts the canvas in a screen, behind its type. */
  showForStage(parent: HTMLElement, exposure: number): void {
    this.canvas.removeAttribute('id');
    this.canvas.className = PORTRAIT_CLASS;
    this.canvas.style.visibility = '';
    parent.prepend(this.canvas);
    this.reset(exposure);
  }

  /** Puts the canvas under the HUD, hidden until the first real frame. */
  showForMatch(hudRoot: HTMLElement, exposure: number): void {
    this.canvas.id = STAGE_CANVAS_ID;
    this.canvas.className = '';
    this.canvas.style.visibility = 'hidden';
    hudRoot.before(this.canvas);
    this.reset(exposure);
  }

  /** Lets the canvas be seen. */
  reveal(): void {
    this.canvas.style.visibility = '';
  }

  /** Takes the canvas off the page and wipes it, so no old frame flashes when it comes back. */
  withdraw(): void {
    this.canvas.remove();
    this.reset(DEFAULT_EXPOSURE);
    this.renderer.clear();
  }

  /** Sizes the canvas, doing nothing when nothing changed: a resize throws away the drawing buffer. */
  fit(width: number, height: number, pixelRatio: number): void {
    const { size, renderer } = this;
    renderer.getSize(size);
    if (size.x === width && size.y === height && renderer.getPixelRatio() === pixelRatio) return;
    renderer.setDrawingBufferSize(width, height, pixelRatio);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.noteCanvasDisturbed();
  }

  /** Calls back when something other than the owner has touched the canvas, so it can redraw. */
  onCanvasDisturbed(listener: () => void): () => void {
    this.disturbListeners.add(listener);
    return () => {
      this.disturbListeners.delete(listener);
    };
  }

  /** Says the canvas was drawn on or wiped by something else: any draw wipes a presented buffer. */
  noteCanvasDisturbed(): void {
    for (const listener of this.disturbListeners) listener();
  }

  /** Throws if any program made so far failed to link; call once they are ready. */
  verifyPrograms(): void {
    if (this.lost) return;
    const gl = this.renderer.getContext();
    for (const live of this.livePrograms()) {
      if (this.verified.has(live) || live.program === undefined) continue;
      if (gl.getProgramParameter(live.program, gl.LINK_STATUS) !== true)
        throw new ShaderLinkError();
      this.verified.add(live);
    }
  }

  /** Makes sure a reflection map exists, waiting on any shader link without blocking. */
  async prepareEnvironment(studio: EnvStudio): Promise<void> {
    if (this.environments.has(studio)) return;
    if (!this.generatorWarm) await this.warmGenerator(studio);
    this.environmentOf(studio);
  }

  /** The reflection map of some surroundings, filtered the first time it is asked for. */
  environmentOf(studio: EnvStudio): THREE.Texture {
    const known = this.environments.get(studio);
    if (known !== undefined) return known.texture;
    this.generator ??= new THREE.PMREMGenerator(this.renderer);
    const target = buildEnvironment(this.generator, studio);
    this.environments.set(studio, target);
    this.pinPrograms();
    return target.texture;
  }

  /** Resolves when every program made so far has linked, or the wait runs out. */
  async whenProgramsReady(): Promise<void> {
    const deadline = performance.now() + PROGRAM_WAIT_MS;
    while (!this.lost && !this.programsReady() && performance.now() < deadline) {
      await delay(PROGRAM_POLL_MS);
    }
  }

  /** Resolves when the card has done everything asked of it so far, or the wait runs out. */
  async whenGpuSettled(): Promise<void> {
    if (this.lost) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence === null) return;
    gl.flush();
    const deadline = performance.now() + GPU_WAIT_MS;
    while (
      !this.lost &&
      gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED &&
      performance.now() < deadline
    ) {
      await delay(GPU_POLL_MS);
    }
    if (!this.lost) gl.deleteSync(fence);
  }

  /**
   * Keeps every program alive for the page's life: Three.js frees a program with the last material
   * using it, and the next match would link it all over again. The set is small and fixed.
   */
  pinPrograms(): void {
    for (const program of this.livePrograms()) {
      if (this.pinned.has(program)) continue;
      this.pinned.add(program);
      program.usedTimes += 1;
    }
  }

  /** Whether every program made so far has linked. */
  private programsReady(): boolean {
    return this.livePrograms().every(programLinkDone);
  }

  /** Every program the renderer holds now. */
  private livePrograms(): LiveProgram[] {
    return (this.renderer.info.programs ?? []) as unknown as LiveProgram[];
  }

  /**
   * Links the filter's programs without waiting on them: a first pass only asks for the programs, by
   * standing compile in for render, and the real pass runs once they are ready.
   */
  private async warmGenerator(studio: EnvStudio): Promise<void> {
    this.generator ??= new THREE.PMREMGenerator(this.renderer);
    const { renderer } = this;
    const realRender = renderer.render;
    renderer.render = (scene, camera) => {
      renderer.compile(scene, camera);
    };
    try {
      buildEnvironment(this.generator, studio, () => this.pinPrograms()).dispose();
    } finally {
      renderer.render = realRender;
    }
    await this.whenProgramsReady();
    this.generatorWarm = true;
  }

  /** A custom shader's identity lasts only while a material uses it, so one material keeps it. */
  private pinBeamShader(): void {
    const camera = new THREE.PerspectiveCamera();
    this.renderer.compile(new THREE.Mesh(new THREE.BufferGeometry(), beamMaterial(0, 0)), camera);
  }

  /** Puts everything a borrower may have changed back. */
  private reset(exposure: number): void {
    const { renderer } = this;
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setClearColor(0, 0);
    renderer.toneMappingExposure = exposure;
    renderer.shadowMap.autoUpdate = true;
  }

  /** The browser took the context; Three.js has already said it wants it back. */
  private readonly onLost = (): void => {
    this.lost = true;
    watcher?.lost();
  };

  /** The context is back and empty: everything made on the card is gone. */
  private readonly onRestored = (): void => {
    this.lost = false;
    this.environments.clear();
    this.generator = null;
    this.generatorWarm = false;
    this.pinBeamShader();
    for (const listener of this.restoreListeners) listener();
    watcher?.restored();
  };
}

/** The page's renderer, made the first time it is asked for. */
export function rendererHost(): RendererHost {
  host ??= new RendererHost();
  return host;
}

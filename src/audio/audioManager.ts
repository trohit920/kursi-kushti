/**
 * The one place that owns the Web Audio context. It creates the context on the first user gesture,
 * schedules music on the audio clock with a short look-ahead, plays sound effects under a voice cap,
 * and sends everything through a compressor and a soft ceiling so stacked hits cannot clip. If audio
 * is unavailable or fails, every method quietly does nothing and the game runs silent.
 */

import type { Options } from '../core/progression';
import {
  stepEvents,
  stepSeconds,
  stepTime,
  TRACKS,
  type TrackId,
  type TrackPattern,
} from './music';
import { effectiveGain, type SfxId } from './sfxMap';
import { playMusicNote, playSfxVoice } from './synth';

/** Sound effects allowed to play at once; further requests are dropped. */
export const MAX_SFX_VOICES = 12;
/** How often the music scheduler wakes, in milliseconds. */
const SCHEDULER_INTERVAL_MS = 25;
/** How far ahead of the audio clock notes are scheduled, in seconds. */
const LOOKAHEAD_SECONDS = 0.15;
/** Delay between starting music and its first note, in seconds. */
const START_DELAY_SECONDS = 0.06;
/** A scheduler this far behind the audio clock re-aligns to it instead of bursting notes. */
const MAX_LATE_SECONDS = 0.25;
/** Time constant of volume changes, in seconds; avoids zipper noise. */
const VOLUME_SMOOTHING_SECONDS = 0.02;
/** Time the music takes to fade out when it stops, in seconds. */
const MUSIC_FADE_SECONDS = 0.06;
/** How long the context stays awake after the last sound before it is suspended, in milliseconds. */
const IDLE_SUSPEND_MS = 2500;
const CEILING_GAIN = 0.9;
const SHAPER_DRIVE = 1.5;
const SHAPER_CURVE_SIZE = 2048;
const COMPRESSOR_THRESHOLD_DB = -14;
const COMPRESSOR_KNEE_DB = 6;
const COMPRESSOR_RATIO = 20;
const COMPRESSOR_ATTACK_SECONDS = 0.002;
const COMPRESSOR_RELEASE_SECONDS = 0.15;
const GESTURE_EVENTS = ['keydown', 'pointerdown', 'touchend'] as const;

/** Full volume, used until the saved options arrive. */
const DEFAULT_FULL = 100;
/** Share of its level the music keeps while the game is paused; it is ducked, not stopped. */
export const DUCK_FACTOR = 0.3;
/** Why the sound gave up, in plain words, for the one console warning. */
const REASON_UNLOCK = 'the audio context could not start';
const REASON_EFFECT = 'a sound effect could not play';
const REASON_MUSIC = 'the music could not start';
const REASON_SCHEDULER = 'the music scheduler stopped working';

/** Raised when the browser offers no audio context. */
export class AudioUnavailableError extends Error {
  constructor() {
    super('Web Audio is not available in this browser.');
    this.name = 'AudioUnavailableError';
  }
}

/** A refused resume or suspend (for example before a gesture) is retried later, never fatal. */
function ignoreRefusal(): void {}

/** Builds the audio context; replaced in tests and tools. Returns null when audio is unavailable. */
export type ContextFactory = () => AudioContext | null;

/** The default factory: the standard AudioContext, or null when the browser has none. */
export function browserContextFactory(): AudioContext | null {
  return typeof AudioContext === 'undefined' ? null : new AudioContext();
}

/** Soft-clip curve: tanh scaled so the input range -1..1 maps to exactly -1..1. */
function ceilingCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(SHAPER_CURVE_SIZE);
  const norm = Math.tanh(SHAPER_DRIVE);
  for (let i = 0; i < SHAPER_CURVE_SIZE; i++) {
    const x = (i / (SHAPER_CURVE_SIZE - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * SHAPER_DRIVE) / norm;
  }
  return curve;
}

/** Compressor, soft ceiling and final gain into the destination; returns the node to feed. */
export function createMasterChain(ctx: BaseAudioContext): AudioNode {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = COMPRESSOR_THRESHOLD_DB;
  compressor.knee.value = COMPRESSOR_KNEE_DB;
  compressor.ratio.value = COMPRESSOR_RATIO;
  compressor.attack.value = COMPRESSOR_ATTACK_SECONDS;
  compressor.release.value = COMPRESSOR_RELEASE_SECONDS;
  const shaper = ctx.createWaveShaper();
  shaper.curve = ceilingCurve();
  const ceiling = ctx.createGain();
  ceiling.gain.value = CEILING_GAIN;
  compressor.connect(shaper).connect(ceiling).connect(ctx.destination);
  return compressor;
}

/** The nodes of a running context. */
interface Graph {
  ctx: AudioContext;
  musicGain: GainNode;
  sfxGain: GainNode;
  /** Replaced on stopAll so a reset cuts every sound effect tail at once. */
  sfxBus: GainNode;
  musicBus: GainNode | null;
}

/** Where the music scheduler is in the loop. */
interface MusicRun {
  track: TrackPattern;
  startTime: number;
  nextStep: number;
}

/** Synthesised sound for the whole game; safe to call at any time, with or without audio. */
export class AudioManager {
  private readonly createContext: ContextFactory;
  private graph: Graph | null = null;
  private failed = false;
  private volumes: Pick<Options, 'masterVolume' | 'musicVolume' | 'sfxVolume'> | null = null;
  private spare: Graph | null = null;
  private gesturePending = false;
  private wantedTrack: TrackId | null = null;
  private run: MusicRun | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private activeSfx = 0;
  private ducked = false;

  constructor(createContext: ContextFactory = browserContextFactory) {
    this.createContext = createContext;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
    }
  }

  /**
   * Unlocks audio on the first key press, click or tap on the target. Opening the device can hold the
   * page for a third of a second, so if no context is ready yet the opening is handed to defer, and the
   * press itself is not held up. It listens until the context runs, as a browser may want a later press.
   */
  unlockOnFirstGesture(target: Window, defer: (open: () => void) => void = (open) => open()): void {
    const handler = (): void => {
      if (this.graph !== null || this.spare !== null) {
        this.unlock();
      } else if (!this.gesturePending) {
        this.gesturePending = true;
        defer(() => this.openIfGestured());
      }
      if (this.graph?.ctx.state !== 'running' && !this.failed) return;
      for (const name of GESTURE_EVENTS) target.removeEventListener(name, handler);
    };
    for (const name of GESTURE_EVENTS) target.addEventListener(name, handler);
  }

  /** Opens the sound now if a press has asked for it and it has been waiting. */
  openIfGestured(): void {
    if (!this.gesturePending) return;
    this.gesturePending = false;
    this.unlock();
  }

  /**
   * Builds the context ahead of time and leaves it silent, in idle time, as opening the audio device
   * can hold the main thread for a third of a second, and otherwise that lands on the first key press.
   */
  prepareAhead(): void {
    if (this.failed || this.graph !== null || this.spare !== null) return;
    try {
      this.spare = this.buildGraph();
      this.graph = null;
    } catch (error) {
      this.spare = null;
      if (!(error instanceof AudioUnavailableError || error instanceof DOMException)) throw error;
    }
  }

  /** Creates the context if needed and resumes it; call from a user gesture. */
  unlock(): void {
    if (this.failed) return;
    try {
      this.adoptGraph();
      this.wake();
      if (this.wantedTrack !== null && this.run === null) this.beginMusic(this.wantedTrack);
    } catch {
      this.failSilently(REASON_UNLOCK);
    }
  }

  /** The audio context state, or null while there is none; for checks and dev tools. */
  state(): AudioContextState | null {
    return this.graph?.ctx.state ?? null;
  }

  /** The live context, for dev-only measurements. */
  debugContext(): AudioContext | null {
    return this.graph?.ctx ?? null;
  }

  /** Plays a sound effect now; dropped when audio is locked or too many are already sounding. */
  play(id: SfxId): void {
    const graph = this.graph;
    if (graph === null || this.activeSfx >= MAX_SFX_VOICES) return;
    try {
      this.wake();
      const voice = playSfxVoice(graph.ctx, graph.sfxBus, id, graph.ctx.currentTime);
      this.activeSfx += 1;
      voice.ender.onended = () => {
        this.activeSfx = Math.max(0, this.activeSfx - 1);
      };
    } catch {
      this.failSilently(REASON_EFFECT);
    }
  }

  /** Starts a looping track; does nothing if it is already playing, and waits for unlock if locked. */
  startMusic(track: TrackId): void {
    if (this.failed || this.wantedTrack === track) return;
    this.wantedTrack = track;
    if (this.graph === null) return;
    try {
      this.endMusic();
      this.wake();
      this.beginMusic(track);
    } catch {
      this.failSilently(REASON_MUSIC);
    }
  }

  /** Stops the music and, after a short idle, lets the context sleep. */
  stopMusic(): void {
    this.wantedTrack = null;
    this.endMusic();
    this.scheduleIdleSuspend();
  }

  /** Stops the music and its scheduler; effects already sounding, such as a final KO, ring out. */
  stopAll(): void {
    this.stopMusic();
  }

  /** Cuts every sound effect still ringing, for a match that was quit. */
  cutSfx(): void {
    const graph = this.graph;
    if (graph === null) return;
    graph.sfxBus.disconnect();
    graph.sfxBus = this.newBus(graph.sfxGain);
  }

  /** Lowers the music for a pause menu, or brings it back; effects keep their level. */
  setDucked(ducked: boolean): void {
    this.ducked = ducked;
    this.applyVolumes(false);
  }

  /** Applies the master, music and effects volumes (each 0..100) from the saved options. */
  setVolumes(options: Pick<Options, 'masterVolume' | 'musicVolume' | 'sfxVolume'>): void {
    this.volumes = options;
    this.applyVolumes(false);
  }

  /** Makes the graph live: the one built ahead of time, or a new one. */
  private adoptGraph(): void {
    if (this.graph !== null) return;
    if (this.spare === null) {
      this.graph = this.buildGraph();
      return;
    }
    this.graph = this.spare;
    this.spare = null;
    this.applyVolumes(true);
  }

  /** Builds the context and the mixing graph; the volumes saved so far apply straight away. */
  private buildGraph(): Graph {
    const ctx = this.createContext();
    if (ctx === null) throw new AudioUnavailableError();
    const master = createMasterChain(ctx);
    const musicGain = ctx.createGain();
    const sfxGain = ctx.createGain();
    musicGain.connect(master);
    sfxGain.connect(master);
    const graph: Graph = { ctx, musicGain, sfxGain, sfxBus: ctx.createGain(), musicBus: null };
    graph.sfxBus.connect(sfxGain);
    this.graph = graph;
    this.applyVolumes(true);
    return graph;
  }

  /** Makes a fresh pass-through bus feeding a channel gain. */
  private newBus(channel: GainNode): GainNode {
    const bus = channel.context.createGain();
    bus.connect(channel);
    return bus;
  }

  /**
   * Writes the channel gains from the stored volumes, or full volume if none were set. A new graph
   * takes them directly, as a gain node starts at 1 and a smoothed change would let a muted game
   * blip at full volume; later changes are smoothed to avoid zipper noise.
   */
  private applyVolumes(direct: boolean): void {
    const graph = this.graph;
    if (graph === null) return;
    const master = this.volumes?.masterVolume ?? DEFAULT_FULL;
    const duck = this.ducked ? DUCK_FACTOR : 1;
    const music = effectiveGain(master, this.volumes?.musicVolume ?? DEFAULT_FULL) * duck;
    const sfx = effectiveGain(master, this.volumes?.sfxVolume ?? DEFAULT_FULL);
    if (direct) {
      graph.musicGain.gain.value = music;
      graph.sfxGain.gain.value = sfx;
      return;
    }
    const now = graph.ctx.currentTime;
    graph.musicGain.gain.setTargetAtTime(music, now, VOLUME_SMOOTHING_SECONDS);
    graph.sfxGain.gain.setTargetAtTime(sfx, now, VOLUME_SMOOTHING_SECONDS);
  }

  /** Resumes a suspended context unless the tab is hidden, and cancels any pending idle sleep. */
  private wake(): void {
    this.clearIdleTimer();
    const graph = this.graph;
    if (graph === null || graph.ctx.state === 'running' || this.isHidden()) return;
    graph.ctx.resume().catch(ignoreRefusal);
  }

  /** Starts the scheduler for a track at the current audio time. */
  private beginMusic(track: TrackId): void {
    const graph = this.graph;
    if (graph === null) return;
    graph.musicBus = this.newBus(graph.musicGain);
    this.run = {
      track: TRACKS[track],
      startTime: graph.ctx.currentTime + START_DELAY_SECONDS,
      nextStep: 0,
    };
    this.timer = setInterval(this.tick, SCHEDULER_INTERVAL_MS);
    this.tick();
  }

  /** Stops the scheduler and fades the music bus out; the timer never outlives the music. */
  private endMusic(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.run = null;
    const graph = this.graph;
    const bus = graph?.musicBus;
    if (graph === null || bus === null || bus === undefined) return;
    graph.musicBus = null;
    bus.gain.setTargetAtTime(0, graph.ctx.currentTime, MUSIC_FADE_SECONDS / 3);
    setTimeout(() => bus.disconnect(), MUSIC_FADE_SECONDS * 1000 * 2);
  }

  /** Schedules every step that falls inside the look-ahead window; a failure silences the game. */
  private readonly tick = (): void => {
    const graph = this.graph;
    const run = this.run;
    if (graph === null || run === null || graph.musicBus === null) return;
    const { ctx } = graph;
    if (ctx.state !== 'running') return;
    try {
      this.realignIfLate(run, ctx.currentTime);
      while (
        stepTime(run.track, run.startTime, run.nextStep) <
        ctx.currentTime + LOOKAHEAD_SECONDS
      ) {
        this.scheduleStep(graph, run);
        run.nextStep += 1;
      }
    } catch {
      this.failSilently(REASON_SCHEDULER);
    }
  };

  /** Moves a run that fell far behind (a stalled tab) onto the clock at the same loop position. */
  private realignIfLate(run: MusicRun, now: number): void {
    const due = stepTime(run.track, run.startTime, run.nextStep);
    if (now - due > MAX_LATE_SECONDS) {
      run.startTime = now + START_DELAY_SECONDS - run.nextStep * stepSeconds(run.track);
    }
  }

  /** Schedules the notes of one step on the music bus. */
  private scheduleStep(graph: Graph, run: MusicRun): void {
    const bus = graph.musicBus;
    if (bus === null) return;
    const when = stepTime(run.track, run.startTime, run.nextStep);
    for (const event of stepEvents(run.track, run.nextStep)) {
      playMusicNote(graph.ctx, bus, {
        voice: event.voice,
        when,
        velocity: event.velocity,
        hz: event.hz,
      });
    }
  }

  /** Suspends the context shortly after the last sound, unless something needs it again first. */
  private scheduleIdleSuspend(): void {
    this.clearIdleTimer();
    if (this.graph === null) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (this.run === null) this.graph?.ctx.suspend().catch(ignoreRefusal);
    }, IDLE_SUSPEND_MS);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  private isHidden(): boolean {
    return typeof document !== 'undefined' && document.visibilityState === 'hidden';
  }

  /** Suspends on a hidden tab and resumes on return when music is wanted. */
  private readonly onVisibility = (): void => {
    const graph = this.graph;
    if (graph === null) return;
    if (this.isHidden()) {
      graph.ctx.suspend().catch(ignoreRefusal);
    } else if (this.wantedTrack !== null) {
      this.wake();
    }
  };

  /** Gives audio up for the rest of the session: warns once, stops timers and drops the graph. */
  private failSilently(reason: string): void {
    if (!this.failed) {
      console.warn(`Web Audio stopped: ${reason}. The game carries on without sound.`);
    }
    this.failed = true;
    this.endMusic();
    this.clearIdleTimer();
    this.run = null;
    this.graph = null;
  }
}

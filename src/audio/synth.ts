/**
 * Web Audio voices for every sound effect and every music instrument. Each function schedules its
 * nodes on a context at a given time and connects them to a destination node, so the same code runs
 * on a live AudioContext and on an OfflineAudioContext used to measure the output. No samples, no voice.
 */

import type { StepVoice } from './music';
import type { SfxId } from './sfxMap';

/** What a scheduled sound reports back: when it ends and which source ends last. */
export interface Voice {
  endTime: number;
  ender: AudioScheduledSourceNode;
}

interface ToneSpec {
  type: OscillatorType;
  fromHz: number;
  toHz: number;
  when: number;
  duration: number;
  peak: number;
}

interface NoiseSpec {
  filter: BiquadFilterType;
  fromHz: number;
  toHz: number;
  q: number;
  when: number;
  duration: number;
  peak: number;
}

/** Seconds a sound takes to reach full level; avoids a click at the start. */
const ATTACK_SECONDS = 0.003;
/** Level an envelope decays to; exponential ramps cannot reach zero. */
const ENVELOPE_FLOOR = 0.0001;
/** Extra seconds a source runs after its envelope ends before it is stopped. */
const STOP_MARGIN_SECONDS = 0.02;
const NOISE_SECONDS = 1;
const NOISE_SEED = 20240611;
const LCG_MULTIPLIER = 1664525;
const LCG_INCREMENT = 1013904223;
const LCG_MODULUS = 4294967296;
const DEFAULT_BASS_HZ = 55;
const DEFAULT_LEAD_HZ = 440;

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** One second of white noise from a fixed-seed generator, built once per context. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(ctx);
  if (cached !== undefined) return cached;
  const buffer = ctx.createBuffer(1, Math.trunc(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = NOISE_SEED;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * LCG_MULTIPLIER + LCG_INCREMENT) % LCG_MODULUS;
    data[i] = (seed / LCG_MODULUS) * 2 - 1;
  }
  noiseBuffers.set(ctx, buffer);
  return buffer;
}

/** Attack-and-decay level envelope on a fresh gain node. */
function envelope(ctx: BaseAudioContext, when: number, duration: number, peak: number): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(ENVELOPE_FLOOR, when);
  gain.gain.linearRampToValueAtTime(peak, when + ATTACK_SECONDS);
  gain.gain.exponentialRampToValueAtTime(ENVELOPE_FLOOR, when + duration);
  return gain;
}

/** A pitched oscillator that glides from one frequency to another while it decays. */
function tone(ctx: BaseAudioContext, out: AudioNode, spec: ToneSpec): Voice {
  const osc = ctx.createOscillator();
  osc.type = spec.type;
  osc.frequency.setValueAtTime(spec.fromHz, spec.when);
  osc.frequency.exponentialRampToValueAtTime(spec.toHz, spec.when + spec.duration);
  osc.connect(envelope(ctx, spec.when, spec.duration, spec.peak)).connect(out);
  const endTime = spec.when + spec.duration + STOP_MARGIN_SECONDS;
  osc.start(spec.when);
  osc.stop(endTime);
  return { endTime, ender: osc };
}

/** A filtered noise burst whose filter sweeps from one frequency to another. */
function noise(ctx: BaseAudioContext, out: AudioNode, spec: NoiseSpec): Voice {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = spec.filter;
  filter.Q.value = spec.q;
  filter.frequency.setValueAtTime(spec.fromHz, spec.when);
  filter.frequency.exponentialRampToValueAtTime(spec.toHz, spec.when + spec.duration);
  source
    .connect(filter)
    .connect(envelope(ctx, spec.when, spec.duration, spec.peak))
    .connect(out);
  const endTime = spec.when + spec.duration + STOP_MARGIN_SECONDS;
  source.start(spec.when);
  source.stop(endTime);
  return { endTime, ender: source };
}

/** The voice that ends last, which is the one to watch for the whole sound finishing. */
function latest(voices: readonly Voice[]): Voice {
  return voices.reduce((best, voice) => (voice.endTime > best.endTime ? voice : best));
}

type SfxBuilder = (ctx: BaseAudioContext, out: AudioNode, when: number) => Voice[];

const SFX_BUILDERS: Readonly<Record<SfxId, SfxBuilder>> = {
  hitLight: (ctx, out, when) => [
    tone(ctx, out, { type: 'sine', fromHz: 220, toHz: 70, when, duration: 0.12, peak: 0.5 }),
    noise(ctx, out, {
      filter: 'bandpass',
      fromHz: 2400,
      toHz: 1200,
      q: 0.8,
      when,
      duration: 0.07,
      peak: 0.35,
    }),
  ],
  hitHeavy: (ctx, out, when) => [
    tone(ctx, out, { type: 'sine', fromHz: 150, toHz: 45, when, duration: 0.25, peak: 0.65 }),
    noise(ctx, out, {
      filter: 'lowpass',
      fromHz: 3000,
      toHz: 400,
      q: 0.7,
      when,
      duration: 0.16,
      peak: 0.5,
    }),
  ],
  block: (ctx, out, when) => [
    tone(ctx, out, { type: 'triangle', fromHz: 520, toHz: 300, when, duration: 0.1, peak: 0.3 }),
    noise(ctx, out, {
      filter: 'highpass',
      fromHz: 3500,
      toHz: 3500,
      q: 0.7,
      when,
      duration: 0.05,
      peak: 0.25,
    }),
  ],
  perfectBlock: (ctx, out, when) => [
    tone(ctx, out, { type: 'sine', fromHz: 880, toHz: 880, when, duration: 0.55, peak: 0.28 }),
    tone(ctx, out, { type: 'sine', fromHz: 1320, toHz: 1320, when, duration: 0.45, peak: 0.2 }),
    tone(ctx, out, { type: 'sine', fromHz: 1760, toHz: 1760, when, duration: 0.35, peak: 0.14 }),
  ],
  guardBreak: (ctx, out, when) => [
    noise(ctx, out, {
      filter: 'highpass',
      fromHz: 1500,
      toHz: 5000,
      q: 0.5,
      when,
      duration: 0.6,
      peak: 0.45,
    }),
    tone(ctx, out, { type: 'sawtooth', fromHz: 400, toHz: 60, when, duration: 0.35, peak: 0.3 }),
  ],
  warning: (ctx, out, when) => [
    tone(ctx, out, { type: 'sawtooth', fromHz: 180, toHz: 720, when, duration: 0.5, peak: 0.16 }),
    noise(ctx, out, {
      filter: 'bandpass',
      fromHz: 400,
      toHz: 3000,
      q: 2,
      when,
      duration: 0.5,
      peak: 0.2,
    }),
  ],
  ko: (ctx, out, when) => [
    tone(ctx, out, { type: 'sine', fromHz: 240, toHz: 35, when, duration: 0.9, peak: 0.6 }),
    noise(ctx, out, {
      filter: 'lowpass',
      fromHz: 2000,
      toHz: 150,
      q: 0.7,
      when,
      duration: 0.7,
      peak: 0.45,
    }),
    tone(ctx, out, { type: 'sawtooth', fromHz: 300, toHz: 50, when, duration: 0.6, peak: 0.2 }),
  ],
  blip: (ctx, out, when) => [
    tone(ctx, out, { type: 'square', fromHz: 660, toHz: 880, when, duration: 0.07, peak: 0.12 }),
  ],
};

/** Schedules one sound effect to start at the given audio-clock time. */
export function playSfxVoice(
  ctx: BaseAudioContext,
  out: AudioNode,
  id: SfxId,
  when: number,
): Voice {
  return latest(SFX_BUILDERS[id](ctx, out, when));
}

/** One music note or drum hit: its time, loudness (0..1) and, for melodic voices, its pitch. */
export interface MusicNote {
  voice: StepVoice;
  when: number;
  velocity: number;
  hz: number | null;
}

/** Schedules one drum hit: the low and high dhol, or the shaker. */
function playDrumNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  voice: 'dholLow' | 'dholHigh' | 'shaker',
  when: number,
  velocity: number,
): void {
  switch (voice) {
    case 'dholLow':
      tone(ctx, out, {
        type: 'sine',
        fromHz: 120,
        toHz: 48,
        when,
        duration: 0.28,
        peak: 0.7 * velocity,
      });
      break;
    case 'dholHigh':
      tone(ctx, out, {
        type: 'triangle',
        fromHz: 340,
        toHz: 190,
        when,
        duration: 0.12,
        peak: 0.35 * velocity,
      });
      noise(ctx, out, {
        filter: 'bandpass',
        fromHz: 1800,
        toHz: 1200,
        q: 1,
        when,
        duration: 0.05,
        peak: 0.2 * velocity,
      });
      break;
    case 'shaker':
      noise(ctx, out, {
        filter: 'highpass',
        fromHz: 6000,
        toHz: 6000,
        q: 0.7,
        when,
        duration: 0.05,
        peak: 0.12 * velocity,
      });
      break;
  }
}

/** Schedules one pitched note: the bass or the lead. */
function playPitchedNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  note: MusicNote & { voice: 'bass' | 'lead' },
): void {
  const { when, velocity } = note;
  switch (note.voice) {
    case 'bass': {
      const hz = note.hz ?? DEFAULT_BASS_HZ;
      tone(ctx, out, {
        type: 'triangle',
        fromHz: hz,
        toHz: hz,
        when,
        duration: 0.2,
        peak: 0.45 * velocity,
      });
      break;
    }
    case 'lead': {
      const hz = note.hz ?? DEFAULT_LEAD_HZ;
      tone(ctx, out, {
        type: 'triangle',
        fromHz: hz,
        toHz: hz,
        when,
        duration: 0.3,
        peak: 0.3 * velocity,
      });
      break;
    }
  }
}

/** Schedules one music note or drum hit. */
export function playMusicNote(ctx: BaseAudioContext, out: AudioNode, note: MusicNote): void {
  if (note.voice === 'bass' || note.voice === 'lead') {
    playPitchedNote(ctx, out, { ...note, voice: note.voice });
    return;
  }
  playDrumNote(ctx, out, note.voice, note.when, note.velocity);
}

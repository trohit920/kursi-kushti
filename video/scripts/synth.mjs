// Small deterministic synthesis kit for the music bed: seeded noise, drum voices, tones, and a mix bus.
// Pure functions writing into Float32Array buffers; no I/O. Everything is generated, nothing sampled.

export const SAMPLE_RATE = 48000;
export const SEED = 42;

/** Seeded PRNG (mulberry32) returning floats in [-1, 1). */
export function makeNoise(seed = SEED) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
}

/** A stereo mix bus of a fixed length in seconds. */
export function makeBus(seconds) {
  const length = Math.round(seconds * SAMPLE_RATE);
  return {left: new Float32Array(length), right: new Float32Array(length)};
}

/** Adds a mono voice into the bus at a time, with gain and pan in [-1, 1]. */
export function place(bus, voice, atSec, gain = 1, pan = 0) {
  const offset = Math.round(atSec * SAMPLE_RATE);
  const leftGain = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const rightGain = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < voice.length; i++) {
    const index = offset + i;
    if (index < 0 || index >= bus.left.length) continue;
    bus.left[index] += voice[i] * leftGain;
    bus.right[index] += voice[i] * rightGain;
  }
}

/** Kick: a pitch-dropping sine with a fast decay. */
export function kick(seconds = 0.5, startHz = 130, endHz = 42) {
  const out = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const hz = endHz + (startHz - endHz) * Math.exp(-t * 28);
    phase += (2 * Math.PI * hz) / SAMPLE_RATE;
    out[i] = Math.sin(phase) * Math.exp(-t * 7);
  }
  return out;
}

/** One-pole low-pass filtered noise burst; cutoff in Hz, decay rate per second. */
export function noiseBurst(seconds, cutoffHz, decay, seed = SEED) {
  const noise = makeNoise(seed);
  const out = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  const alpha = 1 - Math.exp((-2 * Math.PI * cutoffHz) / SAMPLE_RATE);
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    low += alpha * (noise() - low);
    out[i] = low * Math.exp((-i / SAMPLE_RATE) * decay);
  }
  return out;
}

/** High-passed noise (noise minus its low-pass), for hats and crashes. */
export function brightNoise(seconds, decay, seed = SEED) {
  const noise = makeNoise(seed);
  const out = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  const alpha = 1 - Math.exp((-2 * Math.PI * 6000) / SAMPLE_RATE);
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const value = noise();
    low += alpha * (value - low);
    out[i] = (value - low) * Math.exp((-i / SAMPLE_RATE) * decay);
  }
  return out;
}

/** Snare: a short tone body plus a noise rattle. */
export function snare(seed = SEED) {
  const body = new Float32Array(Math.round(0.25 * SAMPLE_RATE));
  for (let i = 0; i < body.length; i++) {
    const t = i / SAMPLE_RATE;
    body[i] = Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 30) * 0.6;
  }
  const rattle = noiseBurst(0.25, 5000, 18, seed);
  return body.map((value, i) => value + rattle[i] * 1.4);
}

/** Tom or boom: a pitched decaying sine with a little drop. */
export function tom(hz, seconds = 0.8, decay = 5) {
  const out = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    phase += (2 * Math.PI * hz * (1 + 0.4 * Math.exp(-t * 20))) / SAMPLE_RATE;
    out[i] = Math.sin(phase) * Math.exp(-t * decay);
  }
  return out;
}

/** A soft saw-like tone (few harmonics) with attack and release, for bass and pads. */
export function tone(hz, seconds, {attack = 0.01, release = 0.1, harmonics = 4, vibrato = 0} = {}) {
  const out = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const wobble = 1 + vibrato * Math.sin(2 * Math.PI * 5 * t);
    let value = 0;
    for (let h = 1; h <= harmonics; h++) value += Math.sin(2 * Math.PI * hz * h * wobble * t) / h;
    const env = Math.min(1, t / attack) * Math.min(1, Math.max(0, (seconds - t) / release));
    out[i] = value * env * 0.5;
  }
  return out;
}

/** A rising filtered-noise swell that ends at full level. */
export function swell(seconds, seed = SEED) {
  const noise = makeNoise(seed);
  const out = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const progress = i / out.length;
    const alpha = 1 - Math.exp((-2 * Math.PI * (200 + 5000 * progress * progress)) / SAMPLE_RATE);
    low += alpha * (noise() - low);
    out[i] = low * progress * progress * 2;
  }
  return out;
}

/** Converts a MIDI note number to Hz. */
export function midiHz(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

/** Peak absolute level across both channels. */
export function peakOf(bus) {
  let peak = 0;
  for (let i = 0; i < bus.left.length; i++) {
    peak = Math.max(peak, Math.abs(bus.left[i]), Math.abs(bus.right[i]));
  }
  return peak;
}

/** Soft-clips with tanh and scales so the peak sits at the target level in dBFS. */
export function master(bus, targetDb = -1.5) {
  for (const channel of [bus.left, bus.right]) {
    for (let i = 0; i < channel.length; i++) channel[i] = Math.tanh(channel[i] * 1.2);
  }
  const peak = peakOf(bus);
  const scale = peak === 0 ? 0 : 10 ** (targetDb / 20) / peak;
  for (const channel of [bus.left, bus.right]) {
    for (let i = 0; i < channel.length; i++) channel[i] *= scale;
  }
  return bus;
}

/** Encodes the bus as 16-bit stereo PCM WAV bytes. */
export function encodeWav(bus) {
  const frames = bus.left.length;
  const buffer = Buffer.alloc(44 + frames * 4);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + frames * 4, 4);
  buffer.write('WAVEfmt ', 8, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    const clamp = (value) => Math.max(-32768, Math.min(32767, Math.round(value * 32767)));
    buffer.writeInt16LE(clamp(bus.left[i]), 44 + i * 4);
    buffer.writeInt16LE(clamp(bus.right[i]), 46 + i * 4);
  }
  return buffer;
}

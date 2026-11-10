// WAV helpers: parse a PCM WAV buffer for duration and peak level. Pure functions, no I/O.

const RIFF_HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;
const PCM16_MAX = 32768;
const FULL_SCALE_SAMPLE = 32767;

/**
 * Read format and data info from a 16-bit PCM WAV buffer.
 * @param {Buffer} buf
 * @returns {{sampleRate: number, channels: number, samples: Int16Array, durationSec: number, peak: number, rms: number, fullScaleSamples: number}}
 */
export function analyseWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Not a RIFF/WAVE buffer');
  }
  let offset = RIFF_HEADER_BYTES;
  let sampleRate = 0;
  let channels = 0;
  let bits = 0;
  let data = null;
  while (offset + CHUNK_HEADER_BYTES <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + CHUNK_HEADER_BYTES;
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      bits = buf.readUInt16LE(body + 14);
    } else if (id === 'data') {
      // Streaming writers may leave size as 0 or 0xFFFFFFFF; clamp to the buffer.
      const end = size === 0 || body + size > buf.length ? buf.length : body + size;
      data = buf.subarray(body, end);
      break;
    }
    offset = body + size + (size % 2);
  }
  if (!data || bits !== 16 || sampleRate === 0) throw new Error('Expected 16-bit PCM WAV with fmt and data chunks');
  const sampleCount = Math.floor(data.length / 2);
  const samples = new Int16Array(sampleCount);
  let peak = 0;
  let sumSquares = 0;
  let fullScaleSamples = 0;
  for (let i = 0; i < sampleCount; i++) {
    const value = data.readInt16LE(i * 2);
    samples[i] = value;
    const norm = Math.abs(value) / PCM16_MAX;
    if (norm > peak) peak = norm;
    sumSquares += norm * norm;
    if (Math.abs(value) >= FULL_SCALE_SAMPLE) fullScaleSamples++;
  }
  const rms = sampleCount === 0 ? 0 : Math.sqrt(sumSquares / sampleCount);
  return { sampleRate, channels, samples, durationSec: sampleCount / channels / sampleRate, peak, rms, fullScaleSamples };
}

/** Level below which a sample counts as silence when finding where speech ends. */
const SILENCE_LEVEL = 0.01;

/**
 * Seconds from the start to the last sample louder than SILENCE_LEVEL, ignoring trailing silence.
 * @param {{samples: Int16Array, channels: number, sampleRate: number}} wav
 * @returns {number}
 */
export function speechEndSec(wav) {
  const threshold = SILENCE_LEVEL * PCM16_MAX;
  for (let i = wav.samples.length - 1; i >= 0; i--) {
    if (Math.abs(wav.samples[i]) > threshold) return (i + 1) / wav.channels / wav.sampleRate;
  }
  return 0;
}

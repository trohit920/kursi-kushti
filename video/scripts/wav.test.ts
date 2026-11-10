import {describe, expect, it} from 'vitest';
// @ts-expect-error plain ESM script without type declarations
import {analyseWav, speechEndSec} from './wav.mjs';

function makeWav(samples: number[], sampleRate: number): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((value, i) => data.writeInt16LE(value, i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

describe('analyseWav', () => {
  it('computes duration from sample count and rate', () => {
    const wav = makeWav(new Array(22050).fill(0), 22050);
    expect(analyseWav(wav).durationSec).toBeCloseTo(1, 6);
  });

  it('reports peak as a fraction of full scale', () => {
    const wav = makeWav([0, 16384, -8192, 0], 22050);
    expect(analyseWav(wav).peak).toBeCloseTo(0.5, 6);
  });

  it('reports zero rms for silence', () => {
    expect(analyseWav(makeWav([0, 0, 0, 0], 22050)).rms).toBe(0);
  });

  it('counts full-scale samples', () => {
    expect(analyseWav(makeWav([32767, -32768, 5], 22050)).fullScaleSamples).toBe(2);
  });

  it('rejects non-WAV input', () => {
    expect(() => analyseWav(Buffer.from('not a wav file at all'))).toThrow();
  });

  it('tolerates a zero data size written by streaming encoders', () => {
    const wav = makeWav([1000, 2000], 22050);
    wav.writeUInt32LE(0, 40);
    expect(analyseWav(wav).samples.length).toBe(2);
  });
});

describe('speechEndSec', () => {
  it('ignores trailing silence', () => {
    const wav = analyseWav(makeWav([0, 8000, 9000, 0, 0, 0, 0, 0], 4));
    expect(speechEndSec(wav)).toBeCloseTo(0.75, 6);
  });

  it('is zero for pure silence', () => {
    expect(speechEndSec(analyseWav(makeWav([0, 0, 0], 4)))).toBe(0);
  });
});

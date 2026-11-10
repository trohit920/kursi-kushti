// Arranges the original 90 s music bed from scripts/synth.mjs, timed to the shot cues.
// Usage: node scripts/music.mjs  -> public/audio/music.wav. Deterministic: same bytes every run.
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  BOOM_FRAMES,
  DROP_FROM,
  DROP_UNTIL,
  LINE_CUES,
  MURMUR_FROM,
  MURMUR_UNTIL,
  MUSIC_ENTERS,
} from '../src/timeline/cues.ts';
import {FPS, TOTAL_FRAMES} from '../src/timeline/shots.ts';
import {
  brightNoise,
  encodeWav,
  kick,
  makeBus,
  master,
  midiHz,
  noiseBurst,
  peakOf,
  place,
  snare,
  swell,
  tom,
  tone,
} from './synth.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BEAT = 0.5; // 120 BPM
const BAR = BEAT * 4;
const sec = (frame) => frame / FPS;
/** Final hit at 1:26; nothing new after it. */
const FINAL = sec(2580);
/** Build into the final hit starts here. */
const BUILD_FROM = 80;
/** Chord roots per bar (MIDI), an original four-bar loop in D minor. */
const ROOTS = [38, 46, 41, 43];
/** Chord tones above each root (minor, major, major, minor-ish). */
const CHORDS = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 3, 7]];

const inDrop = (t) => t >= sec(DROP_FROM) && t < sec(DROP_UNTIL);

/** Low room tone under the cold open, and the rising murmur under shot 3. */
function ambience(bus) {
  place(bus, noiseBurst(3, 300, 0, 7), 0, 0.02);
  const murmur = noiseBurst(sec(MURMUR_UNTIL - MURMUR_FROM), 900, 0, 8);
  for (let i = 0; i < murmur.length; i++) murmur[i] *= 0.15 + 0.85 * (i / murmur.length) ** 1.5;
  place(bus, murmur, sec(MURMUR_FROM), 0.18, -0.2);
  place(bus, noiseBurst(sec(MURMUR_UNTIL - MURMUR_FROM), 1300, 0, 9), sec(MURMUR_FROM), 0.06, 0.3);
}

/** Booms, the crowd roar at the logo slam, soft hits on lines, and swells into logo moments. */
function accents(bus) {
  for (const frame of BOOM_FRAMES) {
    place(bus, kick(1.6, 110, 32), sec(frame), 0.9);
    place(bus, tom(55, 1.8, 2.5), sec(frame), 0.5);
    place(bus, brightNoise(2.5, 1.6, frame), sec(frame), 0.12);
  }
  const roar = noiseBurst(2.4, 1500, 1.2, 11);
  for (let i = 0; i < 4800; i++) roar[i] *= i / 4800;
  place(bus, roar, sec(BOOM_FRAMES[0]) + 0.05, 0.35);
  for (const frame of LINE_CUES['s04-three']) place(bus, tom(98, 0.9, 4), sec(frame), 0.35);
  for (const frame of LINE_CUES['s10-more']) place(bus, snare(frame), sec(frame), 0.25);
  place(bus, swell(1.5, 12), sec(660) - 1.5, 0.3);
  place(bus, swell(2, 13), sec(DROP_UNTIL) - 2, 0.35);
  place(bus, swell(BAR * 3, 14), FINAL - BAR * 3, 0.3);
}

/** Drums from the music entry to the final hit, with fills in the build. */
function drums(bus) {
  for (let t = sec(MUSIC_ENTERS); t < FINAL - 0.01; t += BEAT) {
    if (inDrop(t)) continue;
    const beatInBar = Math.round((t - sec(MUSIC_ENTERS)) / BEAT) % 4;
    if (beatInBar === 0 || beatInBar === 2) place(bus, kick(), t, 0.75);
    if (beatInBar === 1 || beatInBar === 3) place(bus, snare(Math.round(t * 10)), t, 0.32, 0.1);
    place(bus, brightNoise(0.08, 40, Math.round(t * 100)), t + BEAT / 2, 0.1, -0.3);
    const crashBar = t >= sec(1320) && t < sec(1680) && beatInBar === 0;
    if (crashBar) place(bus, brightNoise(1.5, 2.5, Math.round(t * 7)), t, 0.14, 0.4);
    if (t >= BUILD_FROM) {
      const hitsPerBeat = t >= FINAL - BAR ? 4 : 2;
      for (let k = 1; k < hitsPerBeat; k++) place(bus, snare(k), t + (BEAT * k) / hitsPerBeat, 0.18);
    }
  }
}

/** Bass pulse and pad chords on the four-bar loop. */
function harmony(bus) {
  for (let t = sec(MUSIC_ENTERS); t < FINAL - 0.01; t += BEAT / 2) {
    if (inDrop(t)) continue;
    const bar = Math.floor((t - sec(MUSIC_ENTERS)) / BAR) % ROOTS.length;
    place(bus, tone(midiHz(ROOTS[bar]), BEAT / 2 - 0.02, {harmonics: 6, release: 0.05}), t, 0.22);
  }
  for (let t = sec(MUSIC_ENTERS); t < FINAL - 0.01; t += BAR) {
    const bar = Math.floor((t - sec(MUSIC_ENTERS)) / BAR) % ROOTS.length;
    for (const [i, interval] of CHORDS[bar].entries()) {
      const pad = tone(midiHz(ROOTS[bar] + 24 + interval), BAR, {attack: 0.3, release: 0.4, harmonics: 3, vibrato: 0.002});
      place(bus, pad, t, inDrop(t) ? 0.03 : 0.06, i - 1);
    }
  }
  place(bus, tone(midiHz(26), sec(DROP_UNTIL - DROP_FROM), {attack: 0.2, release: 0.1, harmonics: 3}), sec(DROP_FROM), 0.12);
}

/** The last chord rings out from the final hit and fades before the end. */
function ending(bus) {
  for (const interval of [0, 7, 12, 15]) {
    place(bus, tone(midiHz(38 + 12 + interval), 3.2, {attack: 0.01, release: 2.5, harmonics: 4}), FINAL, 0.08);
  }
}

function main() {
  const bus = makeBus(TOTAL_FRAMES / FPS);
  ambience(bus);
  accents(bus);
  drums(bus);
  harmony(bus);
  ending(bus);
  master(bus);
  const out = resolve(ROOT, 'public', 'audio', 'music.wav');
  mkdirSync(dirname(out), {recursive: true});
  writeFileSync(out, encodeWav(bus));
  const peakDb = 20 * Math.log10(peakOf(bus));
  console.log(`${out} ${(bus.left.length / 48000).toFixed(2)}s peak ${peakDb.toFixed(2)} dBFS`);
}

main();

// Renders every voiceover line of one language with Piper. Usage: node scripts/build-vo.mjs <en|hi>
// Writes public/vo/<lang>/<shot>.wav and durations.json, then reports any line that overruns its shot.
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {voFitProblems} from '../src/timeline/check.ts';
import {SHOTS} from '../src/timeline/shots.ts';
import {analyseWav, speechEndSec} from './wav.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Piper unpacked into tools/piper (git-ignored); override with PIPER_EXE. */
const DEFAULT_PIPER_EXE = resolve(ROOT, 'tools', 'piper', process.platform === 'win32' ? 'piper.exe' : 'piper');
/** Voice per language; licences are listed in the root README. */
const VOICES = {en: 'en_US-lessac-medium', hi: 'hi_IN-pratham-medium'};
/** Slightly slower than Piper's default for a deadpan keynote read. */
const LENGTH_SCALE = {en: '1.05', hi: '1.0'};
/** Pause after each sentence, in seconds. */
const SENTENCE_SILENCE = '0.35';

function main() {
  const lang = process.argv[2];
  if (!(lang in VOICES)) {
    console.error('Usage: node scripts/build-vo.mjs <en|hi>');
    process.exit(2);
  }
  const piperExe = process.env.PIPER_EXE ?? DEFAULT_PIPER_EXE;
  const model = resolve(ROOT, 'voices', `${VOICES[lang]}.onnx`);
  const outDir = resolve(ROOT, 'public', 'vo', lang);
  mkdirSync(outDir, {recursive: true});
  const durations = {};
  for (const shot of SHOTS) {
    if (shot.vo[lang] === '') continue;
    const out = resolve(outDir, `${shot.id}.wav`);
    const args = ['--model', model, '--output_file', out, '--length_scale', LENGTH_SCALE[lang], '--sentence_silence', SENTENCE_SILENCE];
    const run = spawnSync(piperExe, args, {input: shot.vo[lang], encoding: 'utf8'});
    if (run.status !== 0) {
      console.error(`Piper failed on ${shot.id} (exit ${run.status}): ${run.stderr.slice(-300)}`);
      process.exit(1);
    }
    const wav = analyseWav(readFileSync(out));
    durations[shot.id] = Number(speechEndSec(wav).toFixed(3));
    console.log(`${shot.id} speech ${durations[shot.id]}s of ${wav.durationSec.toFixed(2)}s rms=${wav.rms.toFixed(3)}`);
  }
  writeFileSync(resolve(outDir, 'durations.json'), `${JSON.stringify(durations, null, 2)}\n`);
  const problems = voFitProblems(lang, durations);
  for (const problem of problems) console.error(`TOO LONG ${problem}`);
  process.exit(problems.length === 0 ? 0 : 1);
}

main();

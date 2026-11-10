// Synthesise speech with Piper. Usage: node scripts/voice.mjs <voice-name> <text-file> <out.wav>
// Writes a 16-bit WAV and prints its duration, peak and RMS so a clip can be sanity-checked without listening.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyseWav} from './wav.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Piper binary from the BandCraft project (read-only); override with PIPER_EXE.
/** Piper unpacked into tools/piper (git-ignored); override with PIPER_EXE. */
const DEFAULT_PIPER_EXE = resolve(ROOT, 'tools', 'piper', process.platform === 'win32' ? 'piper.exe' : 'piper');
const MIN_AUDIBLE_RMS = 0.005;
// Piper peak-normalises to full scale, so a handful of full-scale samples is normal; many means real clipping.
const MAX_FULL_SCALE_SAMPLES = 5;

function main() {
  const [voiceName, textFile, outFile] = process.argv.slice(2);
  if (!voiceName || !textFile || !outFile) {
    console.error('Usage: node scripts/voice.mjs <voice-name> <text-file> <out.wav>');
    process.exit(2);
  }
  const piperExe = process.env.PIPER_EXE ?? DEFAULT_PIPER_EXE;
  const model = resolve(ROOT, 'voices', `${voiceName}.onnx`);
  for (const [label, path] of [['Piper executable', piperExe], ['Voice model', model], ['Text file', textFile]]) {
    if (!existsSync(path)) {
      console.error(`${label} not found: ${path}`);
      process.exit(2);
    }
  }
  const out = resolve(outFile);
  mkdirSync(dirname(out), {recursive: true});
  const text = readFileSync(textFile, 'utf8').trim();
  const run = spawnSync(piperExe, ['--model', model, '--output_file', out], {input: text, encoding: 'utf8'});
  if (run.status !== 0) {
    console.error(`Piper failed (exit ${run.status}): ${run.stderr.slice(-300)}`);
    process.exit(1);
  }
  const wav = analyseWav(readFileSync(out));
  console.log(`${out} duration=${wav.durationSec.toFixed(2)}s peak=${wav.peak.toFixed(3)} rms=${wav.rms.toFixed(4)} fullScaleSamples=${wav.fullScaleSamples}`);
  if (wav.fullScaleSamples > MAX_FULL_SCALE_SAMPLES) console.warn('WARNING: clip is clipping');
  if (wav.rms < MIN_AUDIBLE_RMS) console.warn('WARNING: clip is near silent');
}

main();

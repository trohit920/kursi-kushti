# Kursi Kushti (formerly Neta Brawls) intro videos: notes

## Tooling
- Remotion 4.0.290 (`remotion`, `@remotion/cli`), react 18.3.1, TypeScript 5.6.3, Vitest. npm cache is `.npm-cache` (see `.npmrc`).
- Piper binary: `tools/piper/` (git-ignored, Windows build copied in 2026-11-10); override with `PIPER_EXE`. Output varies slightly run to run.
- Voices live in `voices/` (git-ignored). Catalogue snapshot: `voices/voices.json` from `https://huggingface.co/rhasspy/piper-voices/resolve/main/voices.json` (180 voices).
- Voice line: `node scripts/voice.mjs <voice-name> <text-file> <out.wav>` prints duration, peak, rms, full-scale sample count.
- Piper peak-normalises output to full scale (peak 0.99997), so mix with volume headroom (TestCard uses 0.8).
- Remotion's bundled ffmpeg has no `volumedetect` filter; decode to WAV and use `scripts/wav.mjs` instead.
- Test render: `npm run render:test` writes `out/test.mp4`.

## Voice survey (catalogue checked 2026-11-10)
- No `en_IN` (Indian English) voice exists in rhasspy/piper-voices. English locales present: `en_GB`, `en_US` only.
- Hindi (`hi_IN`) has three voices, all medium, 22,050 Hz: pratham, priyamvada, rohan.

### Chosen Hindi voice: hi_IN-pratham-medium (male)
- URL: https://huggingface.co/rhasspy/piper-voices/tree/main/hi/hi_IN/pratham/medium
- Licence (MODEL_CARD): CC BY-NC-SA 4.0 (non-commercial, share-alike, attribution). Dataset: AI4Bharat indicnlp_corpus; trained by PravalX.
- Owner gate: non-commercial. Fine for a free fan parody; not if the video is monetised or used in a paid product.

### Other Hindi voices (downloaded for comparison)
- hi_IN-priyamvada-medium (female): CC BY-NC-SA 4.0, same trainer.
- hi_IN-rohan-medium (male): IIT Madras IndicTTS licence (https://www.iitm.ac.in/donlab/indictts/downloads/license.pdf). The PDF could not be fetched (timeout), so its terms are UNVERIFIED.

### Chosen English voice, provisional, flagged for the owner: en_US-lessac-medium
- URL: https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/lessac/medium
- Licence (MODEL_CARD): Lessac Technologies Blizzard 2013 licence, https://www.cstr.ed.ac.uk/projects/blizzard/2013/lessac_blizzard2013/license.html. It is granted per named person or organisation via a form; commercial terms were not verified. Treat as unclear.
- Reason chosen: most natural general English Piper voice and already tested in the BandCraft project. This is a judgement; no person has listened.
- Alternatives (no Indian accent exists in any of them):
  - en_GB-northern_english_male-medium: licence CC BY-SA 4.0 (clear, commercial use allowed with attribution and share-alike); downloaded. Recommended swap if the Lessac licence is a concern.
  - en_US-ryan-high: CC BY-NC-SA 4.0; higher quality, non-commercial.
  - en_GB-cori-high (public domain, female), en_GB-aru-medium (CC BY 4.0, 12 speakers): not downloaded.
  - Hindi voice reading English text: not recommended; phoneme set mismatch would mangle English words.

## Voice checks (measured, not listened to)
No person has listened to any clip. Measured with `scripts/voice.mjs` on a 52-character test line:
- lessac 3.8 s, ryan-high 3.1 s, northern_english_male 3.2 s; pratham 5.1 s, priyamvada 5.7 s, rohan 6.7 s (Hindi line). All rms 0.12-0.20 (audible), 1-2 full-scale samples (Piper normalisation, not clipping).

## Test render
`out/test.mp4`: 1920x1080, 30 fps, 90 frames (3.0 s), H.264 + AAC 48 kHz stereo. Decoded audio: rms 0.076, peak 0.57, speech in 0-1.0 s (English) and 1.5-2.6 s (Hindi), silent between. One frame at 0.5 s viewed: white "NETA BRAWLS" on black, centred.

## Checkpoint 2026-11-10: first version rendered
- Outputs (git-ignored): `out/neta-brawls-intro-en.mp4`, `out/neta-brawls-intro-hi.mp4` (2700 frames, 1920x1080, 30 fps, H.264 + AAC, about 85 MB), plus `-share.mp4` copies at about 24 MB.
- Pipeline: `node scripts/build-vo.mjs en|hi` -> `node scripts/music.mjs` -> `node capture/run.mjs` -> `node scripts/focus.mjs` -> `npx remotion render IntroEn|IntroHi`. Set TEMP/TMP to `.tmp/os-tmp` so the bundle copy stays off C:. Use `--concurrency=1`: three instances ran the PC out of memory.
- Frames live in `public/frames` (Remotion cannot copy a junction from public); `capture/frames` is a junction back to it.
- Voices: lessac (English, licence unclear) and pratham (Hindi, non-commercial), kept for v1 by owner choice. Indic Parler-TTS (Apache 2.0, Indian English) is the planned swap.
- Open: Hindi script not yet checked by a native speaker; loudness about -19 dB (target -16); no independent whole-video review yet; Rally Rumble and Tournament clips play with classic rules; the six-up shot is a static pose, not a turn to camera.

## Checkpoint 2026-11-10: rebrand to Kursi Kushti
- Owner renamed the game to Kursi Kushti everywhere, with the Devanagari line कुर्सी कुश्ती under the logo (game commit 1e0ee2a, video commit 6eab560). Save and cache keys keep the old `neta-brawls-` prefix so saves survive.
- Outputs: `out/kursi-kushti-intro-en.mp4`, `out/kursi-kushti-intro-hi.mp4` (2700 frames, 1080p30), plus `-share.mp4` copies at about 24 MB. Approx loudness -18 dB, peak -1.5 dBFS.
- The final card's line starts 30 frames early (voDelay -30) so the spoken name fits; `voOverlapProblems` guards against it overlapping the previous line.
- Hosting: the owner will publish from a personal laptop via the Cloudflare dashboard (Pages, upload assets, project `kursikushti`). A CLI attempt from the office PC was redirected to Workers and failed; its Worker was deleted, local edits reverted, and the PC logged out.

## Checkpoint 2026-11-13: gameplay recaptured with the 3D fighters
- All 14 clips recaptured from the game with the 3D models of the six featured fighters. `capture/run.mjs` now asks the game for each clip's models through the new `window.__neta.loadModels` hook (dev and hook builds only) on real time, before any menu or match, and stops if any of the six did not arrive or the game logs a fall-back to a built figure. The select-screen portraits then show the models too.
- Fight choreography is unchanged: every hit, block and super lands on the same frame as before, and the fairness test passes.
- Crops: the fight face estimates still match the models within about 0.01 of the frame height, so `scripts/focus.mjs` keeps its fight constants. Close-ups use each model's measured face position (`FACES` in `capture/shots/closeups.mjs`) and a portrait zoom of 2.1, so the bigger heads stay whole.
- Known look of the models, from the game itself: the block pose tucks the head forward (about 1 s per fight hides a face), and the hit flash turns a model pale and see-through for a few frames.

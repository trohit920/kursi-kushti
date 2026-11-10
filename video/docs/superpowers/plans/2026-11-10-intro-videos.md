# Neta Brawls Intro Videos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two finished 90.0-second 1080p30 intro videos for Neta Brawls, Indian English and Hindi, from real gameplay, a Piper voiceover, and original music.

**Architecture:** A Remotion project in this folder composes captured gameplay clips, type and logo animation, a voiceover track, and a music bed into one composition per language, driven by a shared shot timeline in data. Gameplay is captured by scripted browser automation of a hooks-enabled production build of the game. Voiceover is generated offline with Piper from per-shot text.

**Tech Stack:** Node 24, TypeScript, Remotion 4.0.290 with its bundled ffmpeg, Piper (D:\poc\video\piper\piper\piper.exe), playwright-core, Vitest for pure timeline logic.

**Spec:** `SCRIPT.md` (draft 2) and `HANDOFF.md` in this folder. The game's own spec and rulings: D:\poc\neta-brawls\docs\superpowers\specs\2026-11-06-neta-brawls-design.md and D:\poc\neta-brawls\NOTES.md.

## Global Constraints
- Output: 1920x1080, 30 fps, exactly 2700 frames (90.0 s), H.264 MP4 with AAC audio, files `out/neta-brawls-intro-en.mp4` and `out/neta-brawls-intro-hi.mp4`.
- Tagline: "The only campaign you can actually win." (Hindi line approved by the owner).
- Disclaimer on the final card, verbatim: "Parody for fun. Caricatures of public figures. Events are fictional, and no person or party has endorsed this game."
- Logo at 0:03, 0:22, 1:08, 1:26, plus a corner logo throughout from 0:06.
- Fights: Classic, Mitron Mody vs Yatra Rahool; TLC, Shaw Saheb vs Muffler Kejri; No Man Standing, Lal Topi Akhil vs Maya Behen. Every one of the six lands a hit and takes a hit; equal screen time within one second; no shot ends on a fighter lying knocked out; no party favoured.
- No real names, photos, real footage of people, logos, election symbols, flags, religious markers; no jokes on religion, caste, region, gender, health, family, legal cases. Our own words, music, and visuals: no copied keynote lines, music, or visuals; nothing from Italian Brawls.
- Music and sound are original: synthesised for this project or the game's own synthesised audio. No licensed or sampled music.
- Do not modify D:\poc\video or D:\poc\neta-brawls (read only). Keep caches and downloads on D:.
- No emojis, no attribution in commits, files under 500 lines, typed code, tests for pure logic.

## Review Focus
1. Recognisability: faces must be big and readable in every fight shot; a reviewer judges frames at full size.
2. Fairness on screen: count hits landed and taken per fighter and seconds on screen per fighter from the timeline data and capture logs (Task 3 test).
3. Audio sync: voiceover lines must fit inside their shots; a test checks each line's audio duration against its shot (Task 2, Task 5).
4. Exact length and format: ffprobe on each output: 90.0 s, 1920x1080, 30 fps, audio present (Task 5, Task 7).
5. Hindi rendering: Devanagari text renders with a proper font, no tofu boxes or broken conjuncts (Task 6).

---

## Task 1: Project setup, voices, and a 3-second test render

**Files:** Create `package.json`, `.npmrc` (cache on D:), `.gitignore`, `tsconfig.json`, `remotion.config.ts`, `src/index.ts`, `src/Root.tsx`, `src/TestCard.tsx`, `scripts/voice.mjs`, `voices/` (git-ignored), `NOTES.md`.

- [ ] Install Remotion 4.0.290 and matching packages locally with the npm cache on D:, react 18.3.1, TypeScript, Vitest.
- [ ] Find free Piper voices for Indian English and Hindi in the official rhasspy piper-voices list; record each voice's name, licence, and source URL in NOTES.md; download to `voices/`. If no Indian English Piper voice exists, record the options and choose the closest English voice with the reason, flagged for the owner.
- [ ] `scripts/voice.mjs <voice> <text-file> <out.wav>` calls Piper and writes WAV; prints the duration.
- [ ] A 3-second `TestCard` composition: black, white type "NETA BRAWLS", one Piper line in each language. Render to `out/test.mp4`; ffprobe shows 1920x1080, 30 fps, audio stream. Look at one frame.
- [ ] Commit `chore: set up Remotion project and voices`.

## Task 2: Shot timeline and voiceover

**Files:** Create `src/timeline/shots.ts` (the shot list as data: id, start frame, end frame, on-screen text per language, voiceover text per language, sound cues), `src/timeline/check.ts`, `tests/timeline.test.ts`, `vo/en/*.txt`, `scripts/build-vo.mjs`.

- [ ] Tests first: shots cover frames 0-2700 with no gaps or overlaps; logo appearances at 90, 660, 2040, 2580 frames; corner logo from frame 180; disclaimer and tagline text verbatim on the last shot.
- [ ] `build-vo.mjs en` renders each shot's English line with the Indian English voice to `vo/en/<shot>.wav` and writes `vo/en/durations.json`. Test: every line fits inside its shot with at least 0.3 s to spare; if not, shorten words, not shots.
- [ ] Commit `feat: add shot timeline and English voiceover`.

## Task 3: Gameplay capture

**Files:** Create `capture/run.mjs`, `capture/shots/*.mjs` (one per gameplay shot), `capture/log.json`, `tests/fairness.test.ts`.

- [ ] Build the game read-only into a temp folder from D:\poc\neta-brawls HEAD with the test hooks enabled (see its src/main.ts), and serve it on a spare port. Real GPU (ANGLE D3D11, `--force_high_performance_gpu`), 1920x1080, high quality tier.
- [ ] Capture each gameplay shot as a 30 fps image sequence or clip, using `__neta` to stage positions, meters, and fighters, with a close camera so faces are big. Shots: roster wall and six-face push, the three fights, three other match types, phone and laptop play, the six side by side, desaturated speech close-ups.
- [ ] Log per clip: fighters on screen, hits landed and taken per fighter, and seconds on screen per fighter. Test from the log: every featured fighter lands and takes at least one hit; screen time equal within 1 s; no clip's last frame shows a KO pose.
- [ ] Review frames yourself at full size for recognisability and content limits. Commit `feat: capture gameplay shots`.

## Task 4: Music and sound bed

**Files:** Create `scripts/music.mjs` (or reuse the game's synth through Web Audio rendering in a headless page), `audio/music.wav`, `audio/sfx/*.wav`.

- [ ] An original 90 s bed timed to the shot list: room tone, the 0:03 drum hit and roar, three soft hits at shot 4, swell at 0:22, music entering at 0:26, drop for the super windup, slam back, final hit at 1:26, silence at the end. Peaks under -1 dBFS; the bed sits at least 8 dB under the voice during speech.
- [ ] Commit `feat: add original music bed`.

## Task 5: English edit and render

**Files:** Create `src/Intro.tsx`, `src/scenes/*.tsx` (type cards, colour blocks, logo, fight scenes, split screens, final card), `src/Root.tsx` registration for `IntroEn`.

- [ ] Compose per the timeline: the brand's purple, marigold, magenta, and teal; huge clean type; game logo; corner bug; captured clips; voiceover; music.
- [ ] Render `out/neta-brawls-intro-en.mp4`. ffprobe: 90.0 s, 1920x1080, 30 fps, audio. Extract a frame at every shot change and the middle of each shot, and look at all of them. Check loudness roughly with ffmpeg's ebur128 (about -16 LUFS integrated).
- [ ] Commit `feat: render the English intro`.

## Task 6: Hindi script and owner approval

**Files:** Create `vo/hi/script.md` (Devanagari voiceover and on-screen text per shot, with an English back-translation), fonts with Devanagari support (open licence, e.g. Noto Sans Devanagari, downloaded to `fonts/`).

- [ ] Write natural, witty Hindi within the content limits and timing; propose a Hindi tagline equivalent. Stop and present to the owner for approval. Do not record until approved.

## Task 7: Hindi render and final review

- [ ] After approval: `build-vo.mjs hi`, fits-in-shot test, `IntroHi` composition with Devanagari type, render `out/neta-brawls-intro-hi.mp4`, ffprobe and frame review as in Task 5.
- [ ] Commit `feat: render the Hindi intro`.

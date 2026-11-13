# Hand-off: Kursi Kushti (game and intro videos)

Start here on a new machine or in a fresh session. This file is the current state as of 2026-11-11. Read it, then `NOTES.md` in the repo root (game history and rulings) and `video/NOTES.md` (video tooling and checkpoints).

## What this project is
- **The game:** Kursi Kushti (कुर्सी कुश्ती), formerly Neta Brawls. A browser parody fighting game (TypeScript, Three.js, Vite) with stylised caricatures of Indian party leaders under parody names. The repo root is the game, on branch `feat/mvp`. Nothing has been pushed and no remote is set.
- **The videos:** `video/` holds a Remotion project that makes two 90-second intro videos, Indian English and Hindi, from real captured gameplay, Piper voiceover and original synthesised music.
- The repo folder, the package name, and the localStorage and service-worker keys still say `neta-brawls`. Keep the keys as they are, so players' saves survive the rename.

## Current state
- **Game:** the rename to Kursi Kushti is done and committed. `npm run check` passes (3686 tests) and `npm run build` makes `dist/`, about 1.1 MB. The production build has no test hooks.
- **Videos:** first version rendered, then re-rendered with the new name. Outputs are in `video/out/` (git-ignored): `kursi-kushti-intro-en.mp4` and `kursi-kushti-intro-hi.mp4` (2700 frames, 1920x1080, 30 fps, about 85 MB), plus `-share.mp4` copies of about 24 MB. The owner has received the share copies. `npx vitest run` in `video/` passes 30 tests.
- **Hosting:** live at https://kursikushti.pages.dev on Cloudflare Pages, under the owner's personal account. The owner publishes from a personal laptop, never from the office PC. Updates are built from this repo: `npm run build`, then upload `dist/`. `public/_headers` sets the caching rules.
- **3D avatars (pilot, 2026-11-11):** Mitron Mody and Muffler Kejri are 3D models, generated with Stability AI's SF3D from commissioned caricature drawings.
  - **Where:** `public/models/*.glb`, about 160-200 KB each.
  - **How they move:** they are skinned to the game's own joints (`src/render/meshRig.ts`, `avatar*.ts`) and fall back to the built figure if loading fails.
  - **Pipeline:** `tools/avatar-pipeline/`, with art-to-mesh steps in `generate/README.md`.
  - **Approval:** awaiting the owner's go-ahead before converting the other fighters.
  - **Known weak points:** thin bodies, kicks stretching the clothing, a grey back, and mixed matches (model next to a built figure) look inconsistent.
  - **Art:** 12 leaders have models. Ribbon Bhau and Cockroach Convenor stay as built figures by owner decision (2026-11-13).
  - **Credit:** "Powered by Stability AI" is on the About screen, and `NOTICE` covers the SF3D licence.

## Working rules the owner set (binding)
- You are the project manager. Use a plan, a fresh implementer, and an independent reviewer for non-trivial work. Never call anything done without proof from this session: commands, outputs, and screenshots or frames you actually looked at. Say plainly what was not verified.
- No emojis anywhere. Files stay under 500 lines. Typed code, with tests for pure logic.
- **Commits:** author `trohit920 <trohit920@users.noreply.github.com>`. No Co-Authored-By lines, no mention of an AI in commits. Never commit CLAUDE.md, AGENTS.md or .env files.
- Push, deploy, or delete things only when the owner asks. Destructive git operations need an explicit request.
- Keep caches, model downloads and temporary files inside the project, off a small system drive.

## Content limits (binding, from the game's spec and rulings)
- Parody names only; no real names spoken or shown. No photos, photo textures or lifelike faces of real people: stylised caricatures only. The owner has asked several times for real faces; the limit was held each time, and a human caricature artist is the offered route.
- No party logos, election symbols, flags or religious markers. No jokes about religion, caste, region, gender, health, family or legal cases. No incitement.
- Equal treatment: no party favoured in stats, copy or screen time. Every featured fighter lands a hit and takes a hit, and no one is shown humiliated.
- Disclaimer, verbatim: "Parody for fun. Caricatures of public figures. Events are fictional, and no person or party has endorsed this game."

## Setting up on a new machine
- **Node:** 24 or later, because the video scripts import `.ts` files directly using Node's type stripping.
- **Game:** in the repo root, run `npm ci`, then `npm run check` and `npm run dev`.
- **Video:** in `video/`, run `npm ci`.
  - **Piper:** the Windows build ships in `video/tools/piper/` (git-ignored, so it only arrives with a zip of the folder). On another OS, download Piper from the rhasspy/piper releases into that folder, or set `PIPER_EXE`.
  - **Voice models:** in `video/voices/` (git-ignored). If they are missing, download them from huggingface.co/rhasspy/piper-voices: `en_US-lessac-medium` and `hi_IN-pratham-medium`, each the `.onnx` and `.onnx.json`.
  - **Gameplay frames:** in `video/public/frames/` (2.2 GB, git-ignored). With the frames present, recapturing is not needed.
  - **Recapture only:** `npm install --no-save playwright-core` in `video/`, then `npx playwright-core install chromium`. Browsers go to `video/.pw-browsers` by default; override with `PLAYWRIGHT_BROWSERS_PATH`, `PLAYWRIGHT_CORE` or `CHROMIUM_EXE`. The GPU flags in `capture/lib/browser.mjs` are Windows ANGLE D3D11; on macOS or Linux, change them.
  - `capture/frames` is a Windows junction to `public/frames`. Recreate it if the zip drops it, or point the capture scripts at `public/frames`.
- **Zipping:** include the repo and `video/` with `video/voices`, `video/tools`, `video/public/frames` and `video/public/audio`. Leave out `node_modules` (both), `.npm-cache` (both), `video/.tmp`, `dist`, and `video/out` unless the finished videos should travel too.

## Video pipeline (run in `video/`)
1. `node scripts/build-vo.mjs en` and `node scripts/build-vo.mjs hi` write `public/vo/<lang>/*.wav` and `durations.json`. They exit non-zero if a line overruns its shot. Piper adds small random variation, so lengths change slightly on every run; rerun the tests afterwards.
2. `node scripts/music.mjs` writes `public/audio/music.wav`. It is deterministic.
3. `node capture/run.mjs [clip ...]` recaptures gameplay; only needed if the game's look changes. Then `node scripts/focus.mjs` rebuilds the crop tracks.
4. `node scripts/stills.mjs IntroEn <frame> ...` renders review stills to `out/stills/`.
5. Render with `npx remotion render IntroEn out/kursi-kushti-intro-en.mp4 --concurrency=1 --disallow-parallel-encoding --crf=18`, and the same for `IntroHi`.
   - Use concurrency 1: three instances ran a 32 GB laptop out of memory.
   - Set `TEMP` and `TMP` to `video/.tmp/os-tmp` first, so Remotion's 2 GB bundle copy stays off the system drive.
6. Check the result: ffprobe shows 2700 frames, and you look at frames from the rendered file.
   - Remotion's bundled ffmpeg is a stripped build: no `select`, `volumedetect` or `ebur128`. Seek with `-ss` and measure audio with `scripts/wav.mjs`.
   - For copies under 30 MB, re-encode at about 2.3 Mbit/s.

Shot timing lives in `src/timeline/shots.ts` and `cues.ts`. The scenes are in `src/scenes/`, and `src/Intro.tsx` composes them.

## Hosting (next step, from the owner's personal laptop)
- The plan is Cloudflare Pages, project `kursikushti`, so the address would be `https://kursikushti.pages.dev`. It is a static site, free, with no server.
- **Simplest path:** run `npm run build`, then in the Cloudflare dashboard go to Workers & Pages, then Create, then Pages, then Upload assets. Name the project `kursikushti` and drag in `dist/`. The owner also has `kursi-kushti-site.zip` of this build.
- **Warning about the CLI:** wrangler 4.154 redirected `wrangler pages project create` to Workers. It then edited `package.json`, `vite.config.ts`, `.gitignore` and the lockfile, added `wrangler.jsonc`, and failed. That was all reverted on the office PC, the Worker it made was deleted, and the office PC is logged out. If you use the CLI, its message suggests `--force` for classic Pages; that is unverified, so check `git status` afterwards.
- A permanent address replaces the old quick-tunnel sharing setup, which is stopped.

## Open items and owner gates
1. No person has listened to either video. Ask the owner to listen. (The live game itself is confirmed working on the owner's iPhone, 2026-11-13.)
2. The Hindi script, including the tagline "इकलौता चुनाव, जो आप सच में जीत सकते हैं।", has not been checked by a native speaker.
3. **Voice licences:**
   - The Hindi voice pratham is CC BY-NC-SA, non-commercial only.
   - The English voice lessac has unclear terms.
   - The planned swap is AI4Bharat Indic Parler-TTS (Apache 2.0, true Indian English and Hindi). It needs the owner to accept its gated terms on Hugging Face, a Python venv with PyTorch (CUDA), and `pip install git+https://github.com/huggingface/parler-tts.git`.
4. **Monetising** (discussed, not started): get a lawyer's read on parody, personality rights and defamation first. Swap the voices. Start with tips, then rewarded ads or paid cosmetics, priced the same for every party. Never take party money.
5. **Video polish:**
   - Loudness is about -18 dB against a -16 target.
   - The Rally Rumble and Tournament clips play with classic rules, so the game's own mode labels don't show.
   - The six-leaders shot is a still lineup, without the turn to camera.
   - The corner logo covers the game's Random button in the roster shot.
   - No independent whole-video review has been done yet.
6. **Game owner gates, still open:**
   - Real iPhone acceptance testing: closed, the owner confirmed the game works on their iPhone (2026-11-13).
   - Face re-tune, done only through a human caricature artist.
   - A lawyer's read before wide release.

## Where the history is
- **Game:** spec in `docs/superpowers/specs/2026-11-06-neta-brawls-design.md`, plan in `docs/superpowers/plans/`, rulings R1 onwards in the root `NOTES.md`.
- **Video:** script in `video/SCRIPT.md` (draft 2), plan in `video/docs/superpowers/plans/2026-11-10-intro-videos.md`, checkpoints in `video/NOTES.md`.
- The work ledgers in `.superpowers/` and `video/.superpowers/` are git-ignored; they arrive only with a zip of the folder.

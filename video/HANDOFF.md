# Hand-off: Neta Brawls introduction videos

Start here in a fresh session. Read this file, then `SCRIPT.md` in this folder.

## Goal
Two finished 90-second introduction videos for the game Neta Brawls, one in Indian English and one in Hindi, made from real gameplay with Remotion, a Piper voice, and original music. Product-launch quality.

## Your role
You are the project manager and controller. Follow the superpowers process: plan, then build task by task with a fresh implementer and an independent reviewer for each task, a fix loop until findings are addressed, and a final whole-project review. Keep a ledger of every ruling. Never call something done without proof run in this session: commands, outputs, screenshots, and actually watching frames of the rendered video. Report what was not verified. Follow the owner's global CLAUDE.md rules: no emojis, no attribution in commits, files under 500 lines, typed and tested code for logic, and the self-checking loop (check, fix, recheck, stop after five failed tries or a repeated error).

## End goal the owner cares about
Make the game and its video as original as possible: our own words, music, and visual identity. The 2007 iPhone keynote is a reference for pacing and tone only. Copy no lines, music, or visuals from any keynote, show, or game, including Italian Brawls. Fighters must be big and recognisable on screen.

## Projects and tools
- Game: D:\poc\neta-brawls, branch feat/mvp, clean, not pushed. Run with `npm run dev`. For staged shots, build with test hooks: `VITE_NETA_HOOKS` set to the value in src/main.ts gives `window.__neta` (`setState`, `startIn`, and others) in a production build. NOTES.md has the history and all rulings.
- Existing tools, all from another project, D:\poc\video (BandCraft), to reuse, not modify: Remotion 4.0.290 in its node_modules, with bundled ffmpeg at node_modules\@remotion\compositor-win32-x64-msvc\ffmpeg.exe; Piper at D:\poc\video\piper\piper\piper.exe, tested working; one voice, D:\poc\video\voices\en_US-lessac-medium.onnx. Its capture.mjs is a useful pattern for browser capture.
- Browser automation: playwright-core at C:/Users/neo78/AppData/Local/npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright-core, browsers in D:\poc\pw-browsers. Real GPU works with ANGLE D3D11 flags; an RTX 4050 is reachable with --force_high_performance_gpu.
- Put this project's own Remotion setup, voices, captures, and renders in D:\poc\neta-brawls-video. Keep caches off C:.

## Owner decisions, binding
1. Two videos: Indian English and Hindi. Find free Piper voices for Indian English and Hindi (check the official rhasspy piper-voices list; verify licences). Download to D:\poc\neta-brawls-video\voices. If no Indian English Piper voice exists, report the options plainly before choosing.
2. Tagline: "The only campaign you can actually win."
3. Logo early (by 0:05) and several times; exactly 90 s; three fight types between six different fighters; fighters shot big so viewers recognise the real leaders.
4. The Hindi script needs the owner's approval before recording, since its humour must be checked by a native speaker.

## Content limits, binding (from the game's spec and rulings)
- Parody names only; no real names spoken or shown. Show the game's characters, never photos or real footage of real people.
- No party logos, election symbols, flags, religious markers; no jokes about religion, caste, region, gender, health, family, or legal cases; no incitement.
- Equal treatment: cross-party pairs, every featured fighter lands and takes a hit, equal screen time, no one shown humiliated, no party favoured. Check this in review.
- Disclaimer on the final card, verbatim: "Parody for fun. Caricatures of public figures. Events are fictional, and no person or party has endorsed this game."
- Music and sound are original; no licensed or sampled music.

## Suggested tasks
1. Set up the Remotion project here, reusing the installed tools; render a 3-second test with a Piper line.
2. Voices: find, licence-check, download, and test Indian English and Hindi voices.
3. Capture: scripted gameplay capture of every shot at 1080p30, high quality, real GPU, with a close camera; review frames for size, recognisability, and fairness.
4. Music and sound bed from the game's synthesised drums, timed to the shot list.
5. English edit, render, and review by watching frames at every shot change.
6. Hindi script, then owner approval, then Hindi voice, edit, and render.
7. Final review of both videos: content limits, timing to 90.0 s, audio levels, and originality.

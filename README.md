# Kursi Kushti (कुर्सी कुश्ती)

Formerly Neta Brawls. Play it at https://kursikushti.pages.dev.

A 2.5D brawler in the browser: Three.js for the view, a deterministic simulation core underneath, no server and no account. Progress is saved in the browser only.

Parody for fun. Caricatures of public figures. Events are fictional, and no person or party has endorsed this game.

## Run it

Needs Node 20.19 or later (or 22.12 or later) and a browser with WebGL 2.

```
npm ci
npm run dev        # development server at http://localhost:5173
npm run build      # production build into dist/, then checks the chunks parse on the oldest supported browsers
npm run preview    # serves dist/ so you can try the production build and the offline cache
npm run check      # typecheck (app and core), Biome, Vitest
```

Open the page with `?diag=1` to show the on-screen diagnostic panel (graphics, sizes, boot stage, offline cache status). It also opens by itself if the game fails to start.

### Deploy

Every push to `main` deploys the game to Cloudflare Pages (project `kursikushti`, https://kursikushti.pages.dev) through `.github/workflows/deploy.yml`. The workflow runs `npm run check` and `npm run build` first, so a failing check or build never goes live. It needs the repository secrets `CLOUDFLARE_API_TOKEN` (a token with Cloudflare Pages: Edit only) and `CLOUDFLARE_ACCOUNT_ID`. To redeploy without a code change, use "Run workflow" on the workflow's page under Actions.

### Offline and install

The production build registers a service worker. After one visit the game starts without a network, and it can be added to a home screen (standalone, either orientation). The page itself is always fetched from the network first, so a new build shows up on the next load; the cache is only the fallback. Old caches are deleted when a new build takes over. The worker is off in `npm run dev`.

## Controls

Menus: arrow keys or W and S to move, Enter to confirm, Esc to go back.

| Action | Player 1 keyboard | Player 2 keyboard | Gamepad (standard mapping) |
| --- | --- | --- | --- |
| Walk (the whole floor, any direction) | W A S D | Arrow keys | Left stick or D-pad |
| Jump | Space | Enter | A |
| Punch | J | Comma | X |
| Kick | K | Period | Y |
| Special | L | Slash | B |
| Super | I | Semicolon | Right trigger |
| Parry | Left Shift | Right Shift | Left trigger or right bumper |
| Pause | Esc | Esc | Start |

Touch: on a touch screen the game shows a thumb joystick on the left and buttons on the right (jump, punch, kick, special, super, parry). In 2 Players each player gets a full set of on-screen controls. The game plays upright and sideways; sideways gives more room, and a one-time note says so on the title. Mouse users get an on-screen D-pad and the same buttons.

Against the AI a lone pad is player 1. In 2 Players the first pad is player 1 and the second is player 2.

## Match types

| Type | Rule |
| --- | --- |
| Classic | Best of three rounds. |
| Rally Rumble | Five rivals in a row; damage carries over. One player. |
| Last Man Standing | No clock; stay down for ten seconds and lose. |
| No Man Standing | One fall; the arena floor shrinks. |
| TLC | Chairs and ladders can be picked up and used for a few hits; a fighter knocked into a table breaks it and takes a hit. |
| Tournament | Eight fighters, three rounds. One player. |

Versus AI offers a difficulty ladder. 2 Players (same screen) offers every type except Rally Rumble and Tournament.

## Architecture

- `src/core` is the game rules: a pure, deterministic simulation. `stepMatch` takes a state and one input per player and returns a new state, never mutating the old one. It imports nothing outside `src/core`, uses no DOM, no `Math.random`, no `Date`, no trigonometry and no floats in state, so a seed and a list of inputs always replay to the same match. Time is 60 ticks per second. Fighters, moves, match modes, rounds, progression and the AI live here. It compiles on its own under `tsconfig.core.json` with no DOM types.
- `src/input` turns keyboards, gamepads and touch into the same per-player input frame, and keeps held buttons from leaking across screens.
- `src/render` draws the state with Three.js: procedural fighters with sculpted caricature heads, arenas, effects and the camera. Map textures are painted in a Web Worker. Rendering only reads the state; it never changes it.
- Fighters with a 3D model (`public/models/<id>.glb`, listed in `src/render/avatarCatalog.ts`) are drawn from it by `src/render/meshRig.ts`: the model is skinned at load time to bones fitted from per-fighter landmarks and posed from the same joint angles as the built figures. Models load only for the two fighters of a match; one that fails or is late (10 s) is drawn as its built figure instead.
- `tools/avatar-pipeline` turns an image-to-3D mesh into a game model: `npm ci` there, then `node build-avatar.mjs <source.glb> <fighterId>` normalises it (faces +Z, ground disc cut, upright, feet on the floor) and compresses it (meshopt, WebP texture). Source drawings and raw meshes stay out of the repo. The models are made with Stability AI's SF3D (steps in `tools/avatar-pipeline/generate/README.md`); see `NOTICE`.
- `src/ui` holds the DOM screens (title, menus, select, results, options) and the HUD; screens only report what the player did.
- `src/audio` is the synthesised sound.
- `src/app` wires it together: `flow.ts` owns the save, the screens and the single running match, `game.ts` runs the fixed-step loop, `registerSw.ts` registers the offline worker.
- `public/sw.js` is the service worker; `vite.config.ts` fills in its cache name and file list at build time. Fighter models are not precached: each is fetched network first when a match needs it and kept in a separate `neta-brawls-models` cache that survives new builds. `public/_headers` sets Cloudflare Pages caching: a year, immutable, for hashed `/assets/*`; revalidation every time for `/models/*`, whose names do not change. `scripts/make-icons.mjs` draws the app icons, and `scripts/checkChunks.mjs` fails the build if a chunk uses syntax the oldest supported browsers cannot parse.
- `index.html` carries the boot diagnostic as plain script, so a browser that cannot run the bundle can still say why.
- Tests are in `tests/`, deterministic with fixed seeds. Most do no I/O; a few deliberately read source files (CSS, HTML, `src/core` imports and `public/sw.js`) to pin rules that live in text.

## Intro video

`video/` is a Remotion project that renders two 90-second intro videos (English and Hindi) from captured gameplay, Piper voiceover and synthesised music. It needs Node 24 or later. Piper (`video/tools/piper/`, or set `PIPER_EXE`), the voice models (`video/voices/`) and the captured frames are not in the repo.

```
cd video
npm ci
npm test                                   # timeline and voiceover checks
node scripts/build-vo.mjs en               # voiceover; same for hi
node scripts/music.mjs                     # music bed
npx remotion render IntroEn out/kursi-kushti-intro-en.mp4 --concurrency=1
```

Voices, from rhasspy/piper-voices: `en_US-lessac-medium` (Lessac Technologies Blizzard 2013 licence) and `hi_IN-pratham-medium` (CC BY-NC-SA 4.0, non-commercial). The music is original.

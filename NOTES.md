# Neta Brawls Notes

## Task 1 checkpoint
- Shipped: scaffold, mulberry32 rng, fixed-step clock, purity test.
- Versions (exact, all compatible, no conflicts): three 0.187.0, typescript 7.0.2, vite 8.3.6, vitest 5.1.0, @biomejs/biome 2.6.5, @types/three 0.187.0, @types/node (tests only).
- Clock keeps integer carry in millisecond-ticks (ms * 60, compared to 1000), so no float state.
- Brief deviation: the "8 ms twice gives 0 then 1" case is arithmetically impossible at exact 60 Hz (16 ms < 16.67 ms), so the test uses 9 ms twice.
- Purity test follows ruling R1 (code-use patterns, not bare prose).

## Task 6 checkpoint (first playable)
- Shipped: Three.js view, keyboard input, DOM HUD, game loop; the game boots straight into Player vs AI (MLA). Dev-only `window.__neta` has `getState()` and `renderer`.
- Files: `src/app/game.ts`, `src/input/keyboard.ts`, `src/main.ts`, `src/ui/hud.ts`, `src/ui/styles.css`, `src/render/{matchView,poses,viewMath,toon,rig,rigParts,rigHead,arena,arenaProps}.ts`, `src/core/types.ts` (FighterVisual), `src/core/rounds.ts` (KO gravity fix).
- Additions beyond the brief's file list: `viewMath.ts` (pure interpolation and camera framing), `toon.ts`, and `rigParts`/`rigHead`/`arenaProps`, split out to keep files under 500 lines.
- Input: a key tapped and released between steps is still reported once (`KeyboardInput.read`), so tap presses survive slow frames.
- Temporary: fighter looks and ids live in `PLACEHOLDER_VISUALS` in `rig.ts` and names in `main.ts`; Task 7 moves them to fighter data.
- Core behaviour kept: pressing a move button locks out walking and jumping until recovery ends, and a step with both a walk and an attack press does not move.
- Known limit: only KO'd fighters fall during roundEnd, per the ruling. A surviving fighter in the air at round end, or both at a timeout, stays frozen mid-air until the reset.
- Next: Task 7 (meters and combo chains). Hit sparks and camera shake belong to Task 11, auto-pause to Task 19.

## Task 11 checkpoint (render combat depth)
- Shipped: ground telegraph bands (`telegraphView.ts`), pooled sparks, rings and camera shake (`fx.ts`, planned by pure `fxPlan.ts`), exaggerated special and super poses, Firewall Patch shield bubble on the rig, meter bars and passive text in the HUD, ready glow on the L and I on-screen keys, event callouts (move name, PERFECT!, GUARD BREAK!, N HIT COMBO), a Rematch arm delay, and a small two-card fighter pick overlay (Task 15 replaces it).
- Pure and tested: `hudModel`, `eventCallouts`, `rematchGuard` (600 ms), `fxPlan`, `telegraphProgress`, special and super key poses, `fighterChoice` and `opponentFor`.
- Telegraph look: dark floor tint, a fill that grows centre-out with the startup, bright border, and a light curtain with end posts that rise with the fill so the zone reads from the side camera. Gold is a super, hot magenta a special; the growing fill and rising curtain are the non-colour cue.
- Reduced motion: no camera shake, no body flash, no telegraph pulse, CSS animations off. Particles and rings still show.
- Dev only (`import.meta.env.DEV`): `window.__neta` gains `eventLog`, `setState` and `shake()`. `Game.debugReplaceState` is the only production-code addition for it.
- Rematch fix: the button is disabled and unfocused for 600 ms after the end panel shows, and the click handler checks the same guard.
- Known limits: the Hud event-callout timers use real time, so they keep running while the game is paused (no pause exists until Task 19). Special and super meter bars show only the player 1 key glow; hotseat player 2 keys do not exist yet.
- Next: Task 12 onward.

## Task 12 checkpoint (full roster, balance)
- Shipped: dumdaar, chhote, ilaka, filebabu, canteen, retake with all six passives (Thick Skin, Family Seat, Home Turf, Red Tape, Hostel Hustle, Retake), 24 new moves, balance and round-length tests (`tests/core/balance.test.ts`, harness in `tests/core/balanceHarness.ts`).
- Retuned for rulings R19 and R20: `MAX_HEALTH` 1000 to 3000 (AI rounds were 11 s, now about 30 s); super base damage 750 (dumdaar 560, canteen 850, retake 800); `SUPER_MAX` 2500; `PERFECT_SUPER_BONUS` 250 (Retake 500); Student Leader health is 90 percent of `MAX_HEALTH`, Dada Dumdaar 100 percent with softer hits; per-fighter finisher, special and super damage in `DAMAGE_TUNING` (`moves.ts`). Replay golden hash re-recorded.
- Family Seat stays spent across rounds of a match (`rounds.ts` carry-over). `FighterDef` gained `perfectWindowTicks` and `perfectSuperBonus`. The select screen still offers only two fighters (Task 15).

## Task 15 checkpoint (menus, select, hotseat; phase 3 demo)
- Shipped: title, main menu (Versus AI, 2 Players, Leaderboard, About; Options comes with Task 19), difficulty ladder, character select with all 8 fighters and a live 3D preview, a pre-match screen, results, leaderboard, about, and local 2-player hotseat. The Task 11 pick overlay and its CSS are gone.
- Flow: `src/app/flow.ts` holds the save, the one `Game` and the one shared `PortraitStage`, and shows screens through `src/ui/router.ts`. Screens only report what the player did. `Game.start(setup)` builds a `MatchSession` from a factory (`src/app/matchSession.ts`: fresh canvas and `MatchView`, keyboard, HUD, on-screen keys against the AI) and `Game.stop()` disposes it, so every match has its own session and a second start is ignored.
- GPU: `src/render/webgl.ts` releases a finished renderer's context at once (`forceContextLoss`). Title and plain menus use no WebGL and no animation frames. Select, pre-match and results share the stage in `src/render/portrait.ts`; it is disposed when a plain screen or a match takes over. Under reduced motion it draws once per change instead of looping.
- Pure and tested: `selectModel` (locks, affordability, wrapping cursors, who may pick what, key map), `resultsModel`, `keyNames`, `buildMatchResult`, `PASSIVE_COPY`. `src/ui/copy.ts` holds non-fighter words in one place so guardrails are easy to check.
- Save: `src/app/storage.ts` now never throws for any store failure and reports `storageAvailable: false`; the score sanitises `healthPct` and `roundsWon`. With blocked storage progress lives in memory for the session, and results and select show "Progress cannot be saved: browser storage is blocked."
- Disclaimer: one element, the page footer, shown on every screen outside a match. Title and About show it large rather than repeating it. The `#stage` canvas is created per match, not in `index.html`.
- Select input: Versus AI uses A/D or arrows and J, Enter or Space; hotseat P1 uses A/D and J, P2 arrows and comma, Enter acts for whoever is still choosing. B buys, Esc takes back the latest pick and then leaves. A tap highlights, a second tap on the same tile picks; tiles act for the first side still choosing.
- Versus AI opponent: defaults to Random, drawn with `crypto.getRandomValues` from the whole roster except the player's fighter, so locked fighters can appear. Rematch keeps the same opponent with a new seed.
- Dev only (`import.meta.env.DEV`): `window.__neta` now has `getState()` (null between matches), `renderer()`, `stageRenderer()`, `eventLog()`, `shake()`, `setState()`. `renderer` and `eventLog` became functions because they change per match.
- Known limits: no way to leave a match early until the pause menu (Task 19). No touch controls in hotseat (ruling R22). The results screen's 600 ms button delay reuses `rematchGuard`.
- Next: Task 16 onward.

## Task 16 checkpoint (caricature art and animation; phase 4)
- Shipped: per-fighter silhouettes and props, keyed animation, KO flop, win poses, instanced crowd, stage dressing. Contact sheet in `docs/screenshots/phase4-roster.png`, mid-match in `phase4-match.png`.
- Look data: `FighterVisual` (`src/core/types.ts`) gained `hair`, `moustache`, `brows`, `mouth`, `sleeves`, `worn` and `specialProp`/`superProp`, all plain data. `moustache` is now a style, `spectacles` moved into `worn`. Models are generated in `rig.ts`, `rigHead.ts`, `rigHair.ts`, `costumes.ts`, `moveProps.ts` and `cloth.ts`.
- Merging: `PartBuilder` (`rigParts.ts`) merges one rigid body part into a toon mesh, a hull and an unlit mesh with vertex colours, so a fighter is about 25 draw calls and has four materials. `mergeStatic.ts` bakes the arena to one mesh per material. Sparks are one `InstancedMesh`; they shrink rather than fade because instances share one opacity. Budget checked per rig in `tests/render/rig.test.ts` and live through `renderer.info`.
- Animation: `animationFor(fighter, tick, context)` in `animations.ts` returns an `AnimationFrame` (pose, squash, cape flow, stack lean, prop cue). `poseFor` stays the base for movement and stuns. `context` holds what state cannot say: ticks since a hit, a KO and a win, tracked by `MatchView` from events. Signature pose data is in `rosterPosesA.ts`/`rosterPosesB.ts`. `poseFor` no longer poses attacks: it returns the guard, and `animationFor` keys every attack.
- Rulings taken: Dr. Dashboard wears a headset instead of glasses, so eyewear belongs to File Babu (square frames) and Retake Raja (sunglasses). Ilaka's super uses the giant ribbon scissors to fit Grand Inauguration; Retake's super uses the clapperboard. Chhote gets a silver spoon and Canteen a blank notice board, matching their move names.
- Skin tones were reassigned so they do not track status, heroism or archetype; the crowd has a wide range too.
- Reduced motion: no shake, no body flash, rings capped, crowd holds still. `motionContext` and `motionFrame` in `animations.ts` decide the rest: no squash at all, and KO and win poses jump straight to settled.
- Ruling R23: Bhashan's sleeves are crimson, not coral, so the orator cannot read as saffron-coded; `tests/core/roster.test.ts` now blocks the whole vivid-orange family on clothes.
- Crowd: `crowdLook` pairs 7 shirts with 6 skin tones, so every tone meets every shirt. 162 seats, trimmed to the widest framing and held there by a test; arms draw only while cheering.
- Results screen: the KO'd fighter is centred on the podium (`KNOCKED_OUT_CENTERING`), `RESULTS_ANCHORS` moved, and a fallen stack stays upright on the body rather than reaching off screen.
- Dev server note: QA draws the contact sheet by importing the real render modules from the running dev server; no sheet code is in the repo.

## Task 21 checkpoint (14 parody fighters)
- Shipped: the 8 invented fighters are gone; 14 parody fighters in `src/core/data/rosterA.ts` and `rosterB.ts` (engine tuning blocks in `fighterTuning.ts`, move names in `moveNames.ts`). `FighterDef` gained `passiveName` and `passiveLine`; `passiveCopy.ts` is deleted and the select screen reads the fighter data. Save version is 2 (v1 saves upgrade, unknown ids drop). New disclaimer in `index.html` and `DISCLAIMER` in `src/ui/copy.ts`, kept equal by `tests/ui/contentGuard.test.ts`.
- Poses: the 6 new fighters borrow the nearest of the 8 hand-written pose sets with a few joints changed (`variantOf`); Task 22 builds real looks. The silver spoon prop was removed.
- Balance: tuned in `DAMAGE_TUNING` and combo sequences only. Party-noise test added in `balance.test.ts`.

## Task 22 checkpoint (caricature looks)
- Shipped: real caricature looks for all 14, per the spec table and the research "avoid" lists. Contact sheet in `docs/screenshots/rev2-roster.png`, real select in `rev2-select.png`.
- Look data: `FighterVisual` gained `beard`, `hem`, `legCut`, `palette.accent`, more `hair`, `moustache`, `sleeves` and `worn` values. `tests/core/looks.test.ts` holds each fighter to its table traits, party colour, move props and the forbidden-word list.
- Models: new `garments.ts` (hems, neck cloths, chest camera, bug shell), `rigHeadwear.ts` (beards, the plain cap, the bug hood), `handProps.ts` and `handPropsMoving.ts` (hand props). `moveProps.ts` keeps moving or body-anchored props and the lookup. Clapperboard and notice board are gone.
- Hair must read as hair: locks (`addLocks` in `rigHair.ts`) lie along the scalp in rows, and `BACK_LOCKS` break the rim from behind. A smooth cap with a clean rim read as headwear in QA, so no style leaves one. Thin hair stays as short wisps, since a small smooth crown would read as a skullcap.
- Cap: a low wedge, long front to back, with a crease and nothing else. A taller round cap read as a fez; a puffy one read as wrapped cloth.
- Glasses: frames only, heavy or thin, with the eyes showing. Moustache `trim` is wide and slightly drooped on purpose: a short central bar reads as a toothbrush moustache.
- Scarf: both ends hang in front. A tail streaming behind read as a pennant, which the no-flags rule forbids.
- Poses: every fighter has its own set; the old `variantOf` tweaks and the heavy and tall builds are gone. New sets are in `rosterPosesC.ts` and `rosterPosesD.ts`. Core timing is untouched.
- Belt tools: a small copy of a hand prop rides on the belt and hides while the hand uses it (`buildBeltTools` in `costumes.ts`).
- Unused for now: worn `cape`, `shawl`, `blazer`, `fileStack`, `sunglasses`; hair `mane`, `spiky`, `shaved`; moustache `handlebar`; sleeves `none` and `baggy`. No roster fighter uses them. They stay as possible custom-fighter options (Revision 3); drop any the custom fighter task does not use. Check each against the content limits before offering it.
- Ruling R30: no backpack or school-bag read, since one is tied to a party. The backpack code is deleted and Rahool has a plain water bottle at the belt.
- Fix round 1 lessons, all from a read at small size: a bare-lip jaw beard is a religious grooming style, so any beard has a moustache (test in `looks.test.ts`). Pale brows high on the forehead read as ash marks, so brows stay well darker than the hair and sit low. Green with white reads as a foreign flag palette and a long green stole as religious, so Tez wears a green sports shirt with navy trousers and a short navy stole. Brow tilt was inverted (angry looked worried) and is fixed in `browRoll`.
- Shirt fronts: without a jacket a torso gets a placket and buttons seated on its surface (`placketStations`); a T-shirt (`teeShirt`) gets neither.
- Finishers have no prop slot: Cap Toss, Muffler Whip, Scarf Swing and the like use the worn item or the body.

## Task 30 checkpoint (custom fighter creator)
- Shipped: "Create your own" tile on select in every mode; a creator screen with a live preview on the shared portrait stage; up to 6 saved fighters (`MAX_CUSTOM_FIGHTERS`), each always unlocked, earning normal Approval, on the leaderboard by name, and never drawn as the random opponent. Save version 3 (v1 and v2 saves upgrade).
- Core: `MatchState.defs` carries both `FighterDef`s; stepping, AI and passives read them, and `getFighterDef` is no longer used by any stepping code. `createMatch` takes optional `defs`; without them it looks the ids up in the roster, so old tests and replays are unchanged (golden hash `f0a89ca1` is the same).
- Custom fighters: `src/core/customFighter.ts` (spec, `buildCustomDef`, `sanitizeCustomSpec`, list helpers) and `src/core/data/customOptions.ts` (the fixed lists). A spec is only accepted when its look equals, key for key, what the option lists build, so an unknown hair, colour or worn piece rejects it. `FighterDef.styleId` is the roster fighter whose poses and moves a custom fighter borrows. The 6 to 8 skin tones are 8; outfit colours are 12 with no orange or white, and an outfit has two cloth colours, so the saffron, white and green trio cannot happen.
- UI: `src/ui/creatorModel.ts` (pure rows, draft, keys) and `src/ui/screens/creator.ts`, `creator.css`. Names are only set with `textContent`. Leaderboard shows "Retired" for a deleted custom fighter. Edit is the E key or button on select.
- Hotseat fix: the second cursor now starts on the next owned fighter, never a locked one.
- Unused options resolved: offered in the creator are hair `mane`, `spiky`, `shaved`; moustache `handlebar`; worn `cape`, `fileStack`, `sunglasses`; sleeves `none`. Deleted with their code: worn `shawl` and `blazer` (the blazer was cut for a too-big look that only suited baggy sleeves, and read as a floating plank with fitted ones), sleeves `baggy`.
- Hidden from the creator on purpose: hair `underCap` and `hooded`, which only exist under headwear.
- Not in the creator: brows and mouth (fixed), hem and leg cut (fixed). Props are the belt or carried items that are visible at rest: megaphone, gavel, scissors, water bottle, file stack, laptop.
- Known limit: a fighter's special and super use the style's move names and poses, with the chosen prop (megaphone, gavel or scissors) in the hand; the other props stay at the belt or carried.

## Task 28 checkpoint (match types, arenas, Rally Rumble, Tournament)
- Shipped: main menu goes to a match type menu, then difficulty, then select. Classic, Rally Rumble and Tournament play; Last Man Standing, No Man Standing and TLC are listed and say they are coming soon (`MATCH_TYPES[id].playable`, flip in Task 29). Hotseat offers Classic only. Six arenas, one per type.
- Core: `src/core/matchTypes.ts`, `rumble.ts`, `tournament.ts`, and `runs.ts`, one seam the flow asks about both run kinds. `createMatch` gained optional `maxRounds` (a one-round fight) and `playerStart` (health and meters carried in). A match with neither has no new key, so the golden hash is unchanged. Task 29's `rules` can replace `maxRounds`.
- Rumble: 5 rivals by seed, one round each, health and meters carried, 15% heal between, a spent Unkillable save stays spent for the run. Any loss or double KO ends it. A level time-out with the player standing counts as beaten.
- Tournament: 8 seats by seed, 7 matches, tier rises a round up to PM. AI-versus-AI is a seeded coin weighted by a seeded form (40 to 60), not a simulation: one simulated match measured a median of 8 ms and a maximum of 37 ms in Chromium, and a quarter-final needs three in one frame. A drawn player match changes nothing and is fought again. After elimination the bracket still finishes, so all 7 matches always decide.
- Rewards (`runApproval`): rumble rival half a win on the tier, plus one win on a full clear. Tournament match one win on its own tier, plus two wins on the picked tier for the title. Not winning adds `LOSS_APPROVAL`. Awarded once per run, in `AppFlow.finishRun`, called as `RunFlow` drops the run.
- Render: `src/render/arena.ts` is now only the id table; recipes live in `src/render/arenas/`, assembled by `kit.ts`, which also owns disposal. `Arena` has `roar` and `update`, so `MatchView` no longer knows about the crowd. `Crowd` takes a `CrowdLayout`. Only flat things and see-through beams sit in front of z = -3, so the floor can grow (the rally tents and barrier moved back for this).
- Select strip: past 16 tiles it becomes two even rows (`rosterColumns`). `selectDossier.ts` was split out of `characterSelect.ts`.
- Dev only: `window.__neta.startIn(arena, [a, b])` starts a match in any arena, including those whose types are not open.
- Known limits: no quitting a run after its first fight until the pause menu (Task 19). `flow.ts` is at 487 lines; split it before adding much in Task 19.

## Task 19 checkpoint (pause, options, polish)
- Shipped: Esc and an on-screen button (under the timer, 44 px tall on touch) pause a match in every mode; the pause menu has Resume, Options and Quit to menu. Quit from a Classic or hotseat match ends it with no award; quit during a Rally Rumble or Tournament asks once first, then drops the run with no award (`RunFlow.abandon`). A hidden tab pauses and never resumes. Options (also on the main menu) has master, music and effects sliders that apply live and persist, plus a controls reference built from `KEY_LAYOUTS` (`controlsSections`), so it follows the later W/S and jump change.
- Structure: `flow.ts` is 471 lines. Save changes moved to `saveKeeper.ts`, results to `resultsFlow.ts`, pause wiring to `pauseFlow.ts` (rules in `ui/pauseModel.ts` and `pauseController.ts`). `Game` gained `pause`, `resume`, `isPaused`, a frame crash path (`onCrash`, parts named in `LoopPart`) and disposes a session whose match cannot be built.
- Pause: no frame is pending while paused and the first frame after a resume counts no time. HUD callouts now expire on game time (`CalloutClock`, driven by the elapsed time `Game` passes to `hud.update`), CSS animations pause while any screen is up, music is ducked (`DUCK_FACTOR`) not stopped. `MatchView.resize` redraws so a resize while paused does not blank the canvas.
- Deferred fixes: Router drops repeats except focus-move keys (`keyRepeat.ts`) and is the only key listener, with an `onMatchKey` hook for Esc; `KeyboardInput` ignores the repeat of a key it never saw go down (held across handoff, rematch, pause), skips preventDefault with Ctrl or Meta, and releases all on Meta release; `stopAll` now stops music and the scheduler but lets effects ring out, `cutSfx` cuts them (used on quit); gains take saved volumes directly at build; `failSilently(reason)` warns once; the scheduler tick is guarded; a render or step exception stops the match and shows a recovery screen naming the part; `startMatch` shows the same screen for a non-WebGL failure; creator Esc asks once when the draft has changes.
- Found in QA: `#screens` (z-index 1, full screen) swallowed every tap meant for the HUD and on-screen keys. It is now `pointer-events: none` and each `.screen` takes events itself.
- Known limits: no gamepad input exists in the game, so there is no gamepad Start. The in-match controls hint in `hud.ts` is still a fixed string, not built from the layout. Default volume is 80.

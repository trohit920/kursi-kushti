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
- Retuned for ruling R19: `MAX_HEALTH` 1000 to 3000 (AI rounds were 11 s, now about 33 s); Strongman and Student Leader health are 90 percent of it; per-fighter finisher, special and super damage in `DAMAGE_TUNING` (`moves.ts`). Replay golden hash re-recorded.
- Family Seat stays spent across rounds of a match (`rounds.ts` carry-over). `FighterDef` gained `perfectWindowTicks` and `perfectSuperBonus`. The select screen still offers only two fighters (Task 15).

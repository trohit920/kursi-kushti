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

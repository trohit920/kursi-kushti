# Neta Brawls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A locally runnable browser arena brawler with 8 parody fighters in chunky 3D, AI ladder, hotseat, progression, audio, touch and gamepad input, and PWA install.

**Architecture:** A pure deterministic core (`src/core`) advances serialisable match state at a fixed 60 Hz from per-player input frames. Thin adapters surround it: Three.js rendering (`src/render`), input devices (`src/input`), DOM screens (`src/ui`), audio (`src/audio`), and storage (`src/app`). Lower layers never import higher ones.

**Tech Stack:** TypeScript (strict), Vite, Three.js, Vitest, Biome. No other runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-11-06-neta-brawls-design.md`

## Global Constraints

- Read the spec's "Hard content guardrails". They apply to every name, line of copy, model, colour, and sound.
- Fighter palettes must not use the saffron, white, and green trio, and no costume has symbols, flags, or religious markers.
- Disclaimer copy, verbatim: "Fictional satire. Names, characters and events do not represent real people, parties, opinions, or facts."
- No emojis anywhere. Conventional Commits. No Co-Authored-By or assistant attribution. Never commit CLAUDE.md, AGENTS.md, node_modules, or caches.
- Files under 500 lines, functions about 50 lines or fewer. Module header comment of 2-3 sentences; one-line doc comment on every function. No magic numbers: named constants. Domain-specific error classes only.
- `src/core` imports nothing outside `src/core`, uses no DOM, no `Math.random`, no `Date`, no trigonometry, no floats in state (use `Math.trunc` on any division). It compiles under `tsconfig.core.json` with no DOM lib.
- `stepMatch` never mutates its input. All state is JSON-serialisable.
- World units: x in 0..1600, y up from 0, 100 units = 1 Three.js unit. Time is ticks at 60 per second.
- Run everything from `D:\poc\neta-brawls`. npm cache stays local through `.npmrc` `cache=.npm-cache`.
- Every task ends with `npm run check` passing (typecheck for both tsconfigs, Biome, Vitest) before commit.
- Tests are deterministic: fixed seeds, no I/O, no mocks.

## Review Focus

1. Tab hidden or a long frame stall: the sim must not fast-forward or spiral; the match auto-pauses when hidden. Test in Task 1 (clock clamp) and Task 19 (browser check).
2. Window loses focus while a key is held: the fighter must not keep walking. Test in Task 6 (keyboard state clears on blur).
3. Both players acting on the same tick: outcome must be fair and not depend on player index. Test in Task 3 (mirror trade) and Task 10 (mirror match symmetry).
4. localStorage blocked, corrupt, or from an older version: the game still runs with defaults and never shows a stack trace. Test in Task 14.
5. WebGL unavailable, or a phone in portrait: a clear plain message, not a blank page. Test in Task 6 (WebGL message) and Task 18 (rotate prompt).

---

# Phase 1: Playable core

## Task 1: Project scaffold, RNG, fixed-step clock

**Files:**
- Create: `package.json`, `.npmrc`, `.gitignore`, `tsconfig.json`, `tsconfig.core.json`, `biome.json`, `vite.config.ts`, `index.html`, `NOTES.md`, `src/core/rng.ts`, `src/core/clock.ts`, `src/core/constants.ts`
- Test: `tests/core/rng.test.ts`, `tests/core/clock.test.ts`, `tests/core/purity.test.ts`

**Interfaces:**
- Produces: `nextRandom(state: number): { value: number; state: number }` (mulberry32; `value` is an integer in 0..2^32-1), `randomInt(state, exclusiveMax)`; `createClock(): ClockState`, `advanceClock(clock: ClockState, elapsedMs: number): { clock: ClockState; steps: number }`. Constants: `TICKS_PER_SECOND = 60`, `MAX_STEPS_PER_FRAME = 5`.

- [ ] Install exact current versions: `three`, and dev `typescript`, `@types/three`, `vite`, `vitest`, `@biomejs/biome`. If `vitest` or `vite` peer versions conflict, use the newest compatible pair and record it in NOTES.md. Scripts: `dev`, `build`, `preview`, `typecheck` (`tsc --noEmit && tsc --noEmit -p tsconfig.core.json`), `lint` (`biome check .`), `test` (`vitest run`), `check` (all three). `.gitignore` covers `node_modules`, `dist`, `.npm-cache`, `CLAUDE.md`, `AGENTS.md`, `.playwright-mcp`.
- [ ] Write failing tests:
  - rng: same seed gives the same first 100 values; different seeds differ; `randomInt(s, 6)` stays in 0..5 over 1000 draws.
  - clock: `advanceClock(c, 1000/60)` gives 1 step; 8 ms twice gives 0 then 1 step (leftover carried); a 10000 ms stall gives exactly `MAX_STEPS_PER_FRAME` steps and carries no backlog (next 0 ms call gives 0 steps); negative elapsed gives 0 steps.
  - purity: scan every `src/core/**/*.ts` source and assert no match for `Math.random`, `Date`, `document`, `window`, `from 'three'`, `Math.sin`, `Math.cos`, `performance`, and no import path that leaves `src/core`. (This test reads files, an allowed exception to the no-I/O rule because it checks source, not behaviour.)
- [ ] Run tests, confirm failure. Implement. Run `npm run check`, confirm pass.
- [ ] `index.html` shows the title text and disclaimer; `npm run build` succeeds. Commit `feat: scaffold project with deterministic rng and fixed-step clock`.

## Task 2: Match state and fighter movement

**Files:**
- Create: `src/core/types.ts`, `src/core/physics.ts`, `src/core/match.ts`
- Modify: `src/core/constants.ts`
- Test: `tests/core/physics.test.ts`, `tests/core/helpers.ts`

**Interfaces:**
- Consumes: rng from Task 1.
- Produces:
  - `InputFrame { left, right, jump, punch, kick, special, super, parry: boolean }`, `NO_INPUT`.
  - `FighterState { id: string; x; y; velocityX; velocityY; knockbackX; facing: 1 | -1; grounded: boolean; health; maxHealth; action: FighterAction; actionTicks: number; attack: ActiveAttack | null; previousInput: InputFrame }`, plus fields added by later tasks.
  - `FighterAction = 'idle' | 'walk' | 'jump' | 'attack' | 'hitstun' | 'blockstun' | 'block' | 'guardBroken' | 'ko'`.
  - `MatchState { tick; seed; rngState; phase: MatchPhase; phaseTicks; round; roundTicksLeft; roundWins: [number, number]; winner: 0 | 1 | null; isDraw: boolean; fighters: [FighterState, FighterState]; events: GameEvent[] }`, `MatchPhase = 'intro' | 'fight' | 'roundEnd' | 'matchEnd'`.
  - `createMatch(config: { fighterIds: [string, string]; seed: number }): MatchState`, `stepMatch(state: MatchState, inputs: [InputFrame, InputFrame]): MatchState`.
- Constants: `ARENA_WIDTH = 1600`, `FIGHTER_HALF_WIDTH = 40`, `FIGHTER_HEIGHT = 180`, `START_X = [500, 1100]`, `WALK_SPEED = 6`, `JUMP_VELOCITY = 20`, `GRAVITY = 1`.

Until Task 4 adds phases, `createMatch` starts in `'fight'`.

- [ ] Write failing tests (helpers provide `deepFreeze`, `run(state, inputs, n)`):
  - walking right for 10 steps moves x from 500 to 560; holding left and right together does not move.
  - jump: after 1 step `y > 0` and `grounded` false; lands at `y === 0` with `grounded` true after 41 steps at most; holding jump does not re-jump without a release; no double jump.
  - cannot leave the arena: x stays in `[FIGHTER_HALF_WIDTH, ARENA_WIDTH - FIGHTER_HALF_WIDTH]`.
  - facing: fighters face each other and swap facing after crossing via jump.
  - grounded fighters cannot overlap: both walking into each other leaves `|x0 - x1| >= 2 * FIGHTER_HALF_WIDTH`, and pinned to a wall the other fighter is what moves.
  - `stepMatch` on a deep-frozen state does not throw and equals a JSON round-trip of itself.
- [ ] Confirm failure, implement, `npm run check`, commit `feat: add match state and fighter movement`.

## Task 3: Attacks, hit detection, health

**Files:**
- Create: `src/core/attacks.ts`, `src/core/data/moves.ts`
- Modify: `src/core/match.ts`, `src/core/types.ts`
- Test: `tests/core/attacks.test.ts`

**Interfaces:**
- Produces: `MoveDef { id; kind: 'light' | 'finisher' | 'special' | 'super'; startup; active; recovery; damage; hitstun; blockstun; reach; knockback; guardBreak: boolean; zone: ZoneDef | null }`, `ActiveAttack { moveId; frame; hasHit: boolean; connected: boolean }`, `getMove(id)`. Event type `GameEvent` with `{ type: 'hit'; attacker: 0 | 1; defender: 0 | 1; moveId; damage; x; y; blocked: boolean }`. Later tasks extend the union.
- Values: punch `{startup 5, active 3, recovery 8, damage 40, hitstun 14, blockstun 8, reach 110, knockback 6}`; kick `{8, 4, 12, 60, 18, 10, 130, 10}`. Hitbox y: `attacker.y + 60` to `attacker.y + 160`. Hurtbox: `x +/- 40`, `y` to `y + 180`. Knockback decays by 1 per tick toward 0.

- [ ] Write failing tests:
  - fighters at x 500 and 600, punch pressed on step 1: health stays 1000 after 5 steps, is 960 after 6 steps, and does not drop again (one hit per attack).
  - out of reach (x 500 and 700): no damage.
  - a hit during hitstun cannot act: defender presses punch during hitstun and no attack starts until `hitstun` ticks pass; attacker cannot attack again until recovery ends.
  - knockback pushes defender away from attacker and stops at the arena wall.
  - jumping defender above the hitbox takes no damage.
  - mirror trade: both punch on the same tick at symmetric positions, both lose exactly 40, and swapping input order yields a mirror image result.
  - health never drops below 0.
  - a `hit` event appears on exactly the landing tick and is gone on the next step.
- [ ] Confirm failure, implement, `npm run check`, commit `feat: add attacks and hit detection`.

## Task 4: Rounds, timer, KO, best of 3, replay determinism

**Files:**
- Create: `src/core/rounds.ts`
- Modify: `src/core/match.ts`, `src/core/types.ts`
- Test: `tests/core/rounds.test.ts`, `tests/core/replay.test.ts`

**Interfaces:**
- Produces: phases as declared in Task 2. Constants `ROUND_TICKS = 3600`, `INTRO_TICKS = 120`, `ROUND_END_TICKS = 150`, `ROUNDS_TO_WIN = 2`, `MAX_ROUNDS = 5`. Events `roundStart`, `ko`, `roundEnd { winner: 0 | 1 | null }`, `matchEnd { winner: 0 | 1 | null }`. `createMatch` now starts in `'intro'`.

- [ ] Write failing tests:
  - inputs are ignored during `intro`, and the timer does not count down until `fight`.
  - health 0 ends the round, the KO'd fighter has action `ko`, and the winner gets a `roundWins` point.
  - timeout: higher health wins. Compare health as a share of `maxHealth`, cross-multiplied in integers. Equal share is a draw with no point.
  - a double KO on one tick is a draw.
  - two wins ends the match with `phase 'matchEnd'` and `winner` set; a third round runs at 1-1.
  - at `MAX_ROUNDS` with no one on 2 wins, the player with more wins takes the match, otherwise `isDraw` true and `winner` null.
  - a new round resets health and positions but keeps `roundWins`.
  - stepping in `matchEnd` changes nothing except `tick`.
  - replay: a fixed input script with seed 42 played twice yields identical JSON at every tick; recorded final-state hash constant checked into the test (a cheap string hash over `JSON.stringify`, defined in the test).
- [ ] Confirm failure, implement, `npm run check`, commit `feat: add round rules and replay determinism test`.

## Task 5: Basic AI

**Files:**
- Create: `src/core/ai/ai.ts`, `src/core/ai/difficulty.ts`
- Test: `tests/core/ai.test.ts`

**Interfaces:**
- Consumes: `MatchState`, `InputFrame`.
- Produces: `DifficultyId = 'panchayat' | 'mla' | 'cm' | 'pm'`, `DifficultyParams { decisionIntervalTicks; attackPct; blockPct; dodgePct; comboPct; meterPct }`, `DIFFICULTIES: Record<DifficultyId, DifficultyParams>`, `AiMemory { rngState; nextDecisionTick; plan: InputFrame }`, `createAiMemory(seed: number): AiMemory`, `decideAi(state: MatchState, self: 0 | 1, params: DifficultyParams, memory: AiMemory): { input: InputFrame; memory: AiMemory }`.
- Values: panchayat `{30, 35, 10, 5, 0, 20}`, mla `{18, 55, 30, 25, 25, 50}`, cm `{10, 70, 50, 55, 60, 80}`, pm `{5, 85, 70, 80, 90, 100}`.

Task 5 uses only attack, approach, and retreat; later tasks extend it for guard, meters, and zones.

- [ ] Write failing tests: far away, the AI walks toward the opponent; in punch reach at `attackPct` forced to 100, it presses an attack within `decisionIntervalTicks`; same seed and state give the same outputs over 600 ticks; memory input is not mutated; an AI-versus-AI match at `cm` finishes (`matchEnd`) within 5 rounds of ticks without error, for seeds 1 to 5.
- [ ] Confirm failure, implement, `npm run check`, commit `feat: add seeded rule-based AI`.

## Task 6: Three.js view, keyboard, HUD: first playable

**Files:**
- Create: `src/render/rig.ts` (joint hierarchy from primitives), `src/render/poses.ts` (pure state to joint angles), `src/render/arena.ts`, `src/render/matchView.ts`, `src/input/keyboard.ts`, `src/ui/hud.ts`, `src/ui/styles.css`, `src/app/game.ts`, `src/main.ts`
- Test: `tests/render/poses.test.ts`, `tests/input/keyboard.test.ts`

**Interfaces:**
- Consumes: `createMatch`, `stepMatch`, `decideAi`, clock.
- Produces:
  - `KeyboardInput` built from pure `applyKeyEvent(held: ReadonlySet<string>, code: string, isDown: boolean)`, `clearHeld()`, and `framesFromHeld(held, layout: KeyLayout): InputFrame`. `KEY_LAYOUTS` holds player 1 and player 2 maps from the spec.
  - `poseFor(fighter: FighterState, tick: number): JointAngles` where `JointAngles` holds a number per joint (radians), pure so it is testable.
  - `FighterRig { root: THREE.Group; applyPose(pose: JointAngles): void }`, `createRig(visual: FighterVisual)`.
  - `MatchView { sync(state: MatchState, alpha: number): void; dispose(): void }`.
  - `Game` in `app/game.ts` owns the loop: rAF to `advanceClock` to `stepMatch`, then `view.sync`.

Fighters are chunky toon-shaded figures: oversized sphere head, capsule limbs, inverted-hull outline. Side-on perspective camera with a slight tilt. Arena: a generic rally stage with bunting in non-national colours, loudspeakers, and tent. HUD is DOM: health bars, round pips, timer, end-of-match panel with rematch.

The game starts straight into Player vs AI (MLA) in this phase. In dev only, expose `window.__neta = { getState() }` for QA.

- [ ] Write failing tests: `framesFromHeld` maps each key per layout; `clearHeld` (fired on window blur and `visibilitychange`) produces `NO_INPUT`; `poseFor` returns different arm angles for walk vs attack active frame, only finite numbers, and is identical across repeat calls.
- [ ] Implement. If WebGL context creation fails, show the DOM message "Neta Brawls needs WebGL. Please enable hardware acceleration or try another browser." rather than a blank page.
- [ ] `npm run check` and `npm run build`.
- [ ] Browser QA through Playwright MCP against `npm run dev`: the match loads with no console errors; pressing keys moves a fighter (`__neta.getState()` confirms); punching lowers AI health; play to match end; rematch works; screenshot saved to `docs/screenshots/phase1.png`.
- [ ] Add NOTES.md checkpoint. Commit `feat: add 3D view, keyboard input, and HUD for first playable`.

**PHASE 1 DEMO: stop implementation briefly; controller shows screenshot and run command to owner, then continues.**

---

# Phase 2: Combat depth

## Task 7: Meters and combo chains

**Files:**
- Create: `src/core/meters.ts`, `src/core/combos.ts`, `src/core/data/fighters.ts`
- Modify: `src/core/attacks.ts`, `src/core/match.ts`, `src/core/types.ts`, `src/core/data/moves.ts`
- Test: `tests/core/meters.test.ts`, `tests/core/combos.test.ts`

**Interfaces:**
- Produces: `FighterDef { id; name; archetype; passive: PassiveId; maxHealth; walkSpeed; specialRecharge; combos: [SignatureCombo, SignatureCombo]; specialMoveId; superMoveId; visual: FighterVisual }`, `SignatureCombo { sequence: [AttackButton, AttackButton, AttackButton]; finisherMoveId }`, `getFighterDef(id)`, `FIGHTERS`. FighterState gains `special`, `super`, `chain: AttackButton[]`, `chainTicksLeft`, `comboHits`.
- Constants: `SPECIAL_MAX = 1200`, default `specialRecharge = 2` per tick, `SUPER_MAX = 1000`, `CHAIN_WINDOW_TICKS = 20`, `SUPER_GAIN_DIVISOR_TAKEN = 2`.
- Pure helpers: `gainSuper(fighter, dealt, taken)`, `resolveChainMove(def, chain, nextButton): string`.

Define `bhashan` (Orator) and `dashboard` (Technocrat) here. Their move ids follow `<fighter>_<slot>`. Finisher values: damage 110, hitstun 30, blockstun 20, knockback 18, `guardBreak` true, startup 10, active 4, recovery 16, reach 140.

- [ ] Write failing tests:
  - special goes from 0 to full in 600 ticks at recharge 2 and clamps at 1200; a mid-round reset keeps super and refills nothing beyond the rule below.
  - new round: special resets to 0; super carries over.
  - super: dealing 40 adds 40; taking 40 adds 20; clamps at 1000.
  - pressing a second attack during a connected attack's recovery cancels into the next hit; after a whiff it does not chain.
  - parametrize `resolveChainMove`: `P,P,K` and `K,P,K` for `bhashan` return their two finishers; `P,K,P` returns plain `punch`; chain clears after the third hit and after `CHAIN_WINDOW_TICKS` idle.
  - `comboHits` increments on connected hits and resets to 0 when the defender leaves hitstun.
- [ ] Confirm failure, implement, `npm run check`, commit `feat: add meters and combo chains`.

## Task 8: Parry, perfect block, guard break

**Files:**
- Create: `src/core/guard.ts`
- Modify: `src/core/attacks.ts`, `src/core/match.ts`, `src/core/types.ts`
- Test: `tests/core/guard.test.ts`

**Interfaces:**
- Produces: FighterState gains `parryHeldTicks`, `perfectWindow`. Events `block`, `perfectBlock { defender }`, `guardBreak { defender }`. Constants `CHIP_DIVISOR = 4`, `PERFECT_BLOCK_WINDOW_TICKS = 8`, `PERFECT_STUN_TICKS = 30`, `PERFECT_SUPER_BONUS = 100`, `GUARD_BROKEN_TICKS = 40`. Pure `resolveDefense(attackMove, defender, def): 'hit' | 'block' | 'perfect' | 'guardBreak'`.

Parry works only on the ground, and holding it stops movement. A held block never expires.

- [ ] Write failing tests: holding parry for longer than the window before impact reduces a kick from 60 to 15 and gives `blockstun`; parry pressed 8 ticks or fewer before impact gives 0 damage, attacker in hitstun for 30 ticks, defender +100 super, and a `perfectBlock` event; parry pressed 9 ticks before is a normal block; finisher against a held block does full damage with action `guardBroken` for 40 ticks; a perfect block beats a guard-break move; no parry in the air; blocking while pressing walk does not move; attack during block starts only after release.
- [ ] Confirm failure, implement, `npm run check`, commit `feat: add parry, perfect block, and guard break`.

## Task 9: Specials, supers, and ground warning zones

**Files:**
- Create: `src/core/telegraphs.ts`
- Modify: `src/core/attacks.ts`, `src/core/match.ts`, `src/core/types.ts`, `src/core/data/moves.ts`, `src/core/data/fighters.ts`
- Test: `tests/core/telegraphs.test.ts`

**Interfaces:**
- Produces: `ZoneDef { offset; width }` (offset from attacker centre along facing; width extends forward), `Telegraph { owner; moveId; x0; x1; activeTick; endTick }`, `MatchState.telegraphs: Telegraph[]`. Events `telegraph`, `specialStart`, `superStart`. Move values: special `{startup 30, active 6, recovery 20, damage 120, hitstun 30, blockstun 20, knockback 16, guardBreak true, zone {offset 40, width 300}}`; super `{startup 60, active 8, recovery 30, damage 300, hitstun 45, blockstun 30, knockback 24, guardBreak true, zone {offset -100, width 700}}`. Zones hit only targets with `y < ZONE_MAX_HIT_Y = 120`.

- [ ] Write failing tests:
  - special cannot start below 1200 meter, in the air, or in hitstun; a successful start empties the meter. Same rules for super at 1000.
  - the telegraph exists from start through its active frames, with x range fixed at start and not following the attacker, and clears after.
  - a defender inside the zone at the active frame takes 120; a defender who walks out first takes 0; a defender who jumps above 120 takes 0.
  - zone clipped to arena bounds.
  - special interrupted during startup removes the telegraph, keeps meter spent; super has armour during startup: takes damage, keeps going.
  - perfect block during the active frame negates a super.
- [ ] Confirm failure, implement, `npm run check`, commit `feat: add specials and supers with ground warnings`.

## Task 10: Passive system with the first two fighters; AI uses full kit

**Files:**
- Create: `src/core/passives.ts`
- Modify: `src/core/attacks.ts`, `src/core/match.ts`, `src/core/types.ts`, `src/core/ai/ai.ts`, `src/core/data/fighters.ts`
- Test: `tests/core/passives.test.ts`, `tests/core/ai.test.ts`

**Interfaces:**
- Produces: `PassiveId` union of all 8 (`onARoll | firewallPatch | thickSkin | familySeat | homeTurf | redTape | hostelHustle | retake`). FighterState gains `passive: PassiveState { rollStacks; shieldHp; shieldCooldown; armorCooldown; usedFamilySeat; slowTicks }`. Pure: `outgoingDamage(attacker, defender, baseDamage): number`, `applyIncoming(defender, damage): { fighter: FighterState; damage: number; flinch: boolean }`, `tickPassive(fighter): FighterState`. Event `passive { player; passive }`.
- Values: On a Roll +5% damage per stack, max 5 stacks, cleared when hit. Firewall Patch absorbs up to `SHIELD_HP = 80`, cooldown `SHIELD_COOLDOWN_TICKS = 600` from the moment it breaks, starts full.

- [ ] Write failing tests:
  - Orator: 5 unanswered hits give base 40 to 50 at max stacks, truncated integer; a hit taken clears stacks; blocked hits do not stack.
  - Technocrat: 40 damage to shield leaves 40 shield and health untouched; 100 damage breaks it, and 20 passes through; shield returns full 600 ticks after breaking.
  - mirror match symmetry with identical mirrored scripts: final states mirror for seed 42.
  - AI tier `pm`: starts parrying or leaves a zone when a telegraph covers it in most of 20 seeded trials (at least 14); tier `panchayat` does so at most 8. AI uses special when full and `meterPct` is 100, and uses a signature sequence when `comboPct` is 100.
- [ ] Confirm failure, implement, `npm run check`, commit `feat: add passive system and teach AI the full kit`.

## Task 11: Render combat depth

**Files:**
- Create: `src/render/telegraphView.ts`, `src/render/fx.ts`
- Modify: `src/render/matchView.ts`, `src/render/poses.ts`, `src/render/rig.ts`, `src/ui/hud.ts`, `src/ui/styles.css`, `src/app/game.ts`
- Test: `tests/render/poses.test.ts`, `tests/ui/hudModel.test.ts`

**Interfaces:**
- Produces: pure `hudModel(state: MatchState): HudModel` holding health and meter percentages, `specialReady`, `superReady`, combo counts, timer seconds, round pips, passive status text. `TelegraphView.sync(telegraphs, tick)`. `Fx.consume(events: GameEvent[])`.

Ground zones are pulsing bright rings that fill as the active tick approaches. Special button indicator lights up when ready; super bar turns gold at 100%. Hit sparks, block flash, perfect-block ring, guard-break burst, exaggerated windup poses for specials and supers. Show the shield visibly on Dr. Dashboard and a roll counter on Bhashan Bhaiya. Camera shake and flashes are skipped under `prefers-reduced-motion`.

Add a basic pick of the 2 fighters on a pre-match overlay so both can be played.

- [ ] Write failing tests: `hudModel` percentages round and clamp 0..100; `specialReady` true exactly at 1200; `superReady` true exactly at 1000; timer never negative; `poseFor` differs between special startup and active.
- [ ] Implement. `npm run check`, `npm run build`.
- [ ] Browser QA: land a three-hit signature combo; perform a parry and a perfect block (use `__neta` to confirm); use special and super and confirm a ground ring shows and is dodgeable; check reduced-motion emulation; screenshot to `docs/screenshots/phase2.png`.
- [ ] NOTES.md checkpoint. Commit `feat: render telegraphs, meters, and combat effects`.

**PHASE 2 DEMO.**

---

# Phase 3: Content and modes

## Task 12: Remaining six fighters, balance test

**Files:**
- Modify: `src/core/data/fighters.ts`, `src/core/data/moves.ts`, `src/core/passives.ts`
- Split if over 500 lines: `src/core/data/moves/*.ts`
- Test: `tests/core/passives.test.ts`, `tests/core/balance.test.ts`, `tests/core/roster.test.ts`

**Interfaces:**
- Consumes: `FighterDef`, passive functions from Task 10.
- Produces: all 8 `FIGHTERS` ids: `bhashan, dashboard, dumdaar, chhote, ilaka, filebabu, canteen, retake`. Values: Thick Skin -15% damage, `walkSpeed 5`, no flinch once per 360 ticks. Family Seat survives one lethal hit per match at 150 health. Home Turf +20% damage while on the half containing its `START_X` for the current side. Red Tape target walk speed -33% for 120 ticks after any connected hit. Hostel Hustle `specialRecharge 3`, `walkSpeed 7`, `maxHealth 900`. Retake perfect window 14 ticks and +200 bonus. Move names are comic and generic: for example Manifesto Slap, Point of Order, Walkout Kick, Ribbon Cutting, White Paper, Committee of Inquiry, Pothole Stomp, Press Conference. Every fighter has unique names for 2 finishers, a special, and a super.

- [ ] Write failing tests: parametrized one per passive with the values above; `roster` asserts 8 unique ids, every referenced move exists, no name contains a word from a banned list held in the test (party names, religions, real-person names); balance: round robin at `cm` with `SEED` 42 and 6 matches for each ordered pair, each fighter's win rate in 25-75%, all matches finish.
- [ ] Confirm failure, implement. Tune only move data, not the test bounds. `npm run check`, commit `feat: complete 8-fighter roster`.

## Task 13: Difficulty ladder behaviour

**Files:**
- Modify: `src/core/ai/ai.ts`, `src/core/ai/difficulty.ts`
- Test: `tests/core/ladder.test.ts`

- [ ] Write failing tests: with the same fighters and 20 fixed seeds, `mla` beats `panchayat` in at least 13, `cm` beats `mla` in at least 12, `pm` beats `cm` in at least 11; a do-nothing player at `panchayat` is not KOed in the first 10 s (beatable by new players).
- [ ] Confirm failure, adjust AI logic only, keeping `DIFFICULTIES` tiers ordered by every field. `npm run check`, commit `feat: tune AI difficulty ladder`.

## Task 14: Progression and save

**Files:**
- Create: `src/core/progression.ts`, `src/app/storage.ts`
- Test: `tests/core/progression.test.ts`

**Interfaces:**
- Produces: `SaveData { version: 1; approval: number; unlocked: string[]; beaten: string[]; leaderboard: LeaderboardEntry[]; options: Options }`, `Options { masterVolume; musicVolume; sfxVolume }` (integers 0..100, default 80), `LeaderboardEntry { fighterId; difficulty; approval; score }`. Pure: `defaultSave()`, `parseSave(raw: string | null): SaveData`, `awardMatch(save, result: MatchResult): SaveData`, `unlockCost(id)`, `purchaseUnlock(save, id): SaveData` (throws `NotEnoughApprovalError` on shortfall). Adapter: `loadSave()`, `writeSave(save)`. These never throw, and report a `storageAvailable` flag.
- Values: win awards panchayat 50, mla 100, cm 200, pm 400; loss awards 10; hotseat awards 0. Beating a locked fighter on `cm` or higher unlocks them. Costs: dumdaar 300, chhote 300, ilaka 500, retake 500. Leaderboard max 10, sorted by `score` descending.

- [ ] Write failing tests: parametrized `parseSave` for null, garbage JSON, wrong version, negative approval, and unknown fighter ids (each returns valid defaults or a sanitised save); `awardMatch` amounts; unlocking by beating and buying; shortfall throws; repeat unlock is a no-op; leaderboard truncation and order; starters always unlocked.
- [ ] Confirm failure, implement, `npm run check`, commit `feat: add approval points, unlocks, and local save`.

## Task 15: Menus, character select, hotseat

**Files:**
- Create: `src/ui/router.ts`, `src/ui/screens/title.ts`, `src/ui/screens/mainMenu.ts`, `src/ui/screens/characterSelect.ts`, `src/ui/screens/difficulty.ts`, `src/ui/screens/results.ts`, `src/ui/screens/leaderboard.ts`, `src/ui/screens/about.ts`, `src/render/portrait.ts`
- Modify: `src/app/game.ts`, `src/main.ts`, `src/ui/styles.css`
- Test: `tests/ui/selectModel.test.ts`

**Interfaces:**
- Produces: `MatchSetup { mode: 'ai' | 'hotseat'; fighterIds: [string, string]; difficulty: DifficultyId | null; seed: number }`, `Game.start(setup)`. Pure `selectModel(save, cursor)` for lock and affordability state, and cursor movement that wraps.

Flow: title (press any key, disclaimer) to main menu (Versus AI, 2 Players, Leaderboard, Options, About) to difficulty to character select with a live 3D model preview, passive description, and locked state with cost to arena intro to match to results (points awarded, new unlocks, rematch, change fighter). All menus work by keyboard with visible focus. Seeds come from `crypto.getRandomValues` in the app layer; the core stays pure.

- [ ] Write failing tests: `selectModel` marks locked fighters, wraps cursor, blocks picking a locked fighter, and in hotseat allows both players the same fighter.
- [ ] Implement. `npm run check`, `npm run build`.
- [ ] Browser QA as a first-time player: walk through all menus by keyboard only; play vs AI on Panchayat; see points increase and persist on reload; unlock a fighter; play a hotseat match with both key layouts; clear localStorage and corrupt it in the browser and confirm the game still starts; screenshots to `docs/screenshots/phase3-*.png`.
- [ ] NOTES.md checkpoint. Commit `feat: add menus, character select, and hotseat mode`.

**PHASE 3 DEMO.**

---

# Phase 4: Juice and platform

## Task 16: Art and animation pass

**Files:**
- Create: `src/render/costumes.ts`, `src/render/animations.ts`, `src/render/crowd.ts`
- Modify: `src/render/rig.ts`, `src/render/poses.ts`, `src/render/arena.ts`, `src/render/fx.ts`, `src/core/data/fighters.ts`
- Test: `tests/render/animations.test.ts`

**Interfaces:**
- Produces: `FighterVisual` per fighter: body proportions (build, head scale), palette, and props from a neutral list (spectacles, megaphone, oversized file stack, giant scissors, sunglasses, laptop, backpack, cape). `animationFor(fighter, tick)` builds on `poseFor` with keyed interpolation, signature windups, squash and stretch.

Every fighter must be recognisable by silhouette alone. Comedic props appear in specials and supers (giant ribbon scissors, flying files). Include a cheering low-poly crowd, a stage backdrop, and bunting. Add a skin-tone range that does not stereotype. Keep draw calls low enough for phone: merged or instanced crowd, under 150 draw calls during a match, checked via `renderer.info`.

- [ ] Write failing tests: all joint values finite for every action across 120 ticks for every fighter; interpolation is continuous (step delta under a named maximum) except on hit reactions; `animationFor` is deterministic.
- [ ] Implement. `npm run check`, `npm run build`.
- [ ] Browser QA: screenshot of the 8 fighters on select and mid-match with a special firing; check against content guardrails; confirm the draw-call budget. Commit `feat: add caricature art and animation pass`.

## Task 17: Audio

**Files:**
- Create: `src/audio/synth.ts`, `src/audio/music.ts`, `src/audio/audioManager.ts`, `src/audio/sfxMap.ts`
- Modify: `src/app/game.ts`
- Test: `tests/audio/sfxMap.test.ts`

**Interfaces:**
- Produces: pure `sfxForEvent(event: GameEvent): SfxId | null`, pure `effectiveGain(master, channel): number` from 0 to 1. `AudioManager { unlock(); play(id); startMusic(track); stopMusic(); setVolumes(options) }`.

Everything is synthesised through Web Audio: hits, block, perfect-block chime, guard-break crash, warning riser, KO, UI blip, and an original looping percussion track with menu and match variants. No sampled or copyrighted audio. No voice. The AudioContext unlocks on first user gesture and fails silently to a no-op when unavailable.

- [ ] Write failing tests: every `GameEvent` type has an explicit mapping (a compile-time exhaustive switch plus parametrized runtime test); `effectiveGain(0, x)` is 0; `effectiveGain(100, 100)` is 1; values clamp.
- [ ] Implement. `npm run check`. Browser QA: no console errors; AudioContext state becomes `running` after a key press. Note honestly that audible quality was not heard by the agent and ask the owner to listen. Commit `feat: add synthesized music and sound effects`.

## Task 18: Touch, gamepad, responsive

**Files:**
- Create: `src/input/touch.ts`, `src/input/gamepad.ts`, `src/input/merge.ts`, `src/ui/touchControls.ts`, `src/ui/rotatePrompt.ts`
- Modify: `src/app/game.ts`, `src/ui/styles.css`, `src/render/matchView.ts`
- Test: `tests/input/merge.test.ts`, `tests/input/gamepad.test.ts`

**Interfaces:**
- Produces: pure `mergeFrames(...frames: InputFrame[]): InputFrame`, `padToFrame(snapshot: PadSnapshot, deadzone = 0.3): InputFrame`, where `PadSnapshot { axes: number[]; buttons: boolean[] }`, standard mapping (A jump, X punch, Y kick, B special, RT super, LT or RB parry, Start pause), pure `shouldShowRotatePrompt(width, height, isTouch)`.

Touch uses a left-thumb joystick and right-thumb buttons with `touch-action: none`, shown only on touch devices. Multi-touch must work: moving and punching at once, using pointer ids. `pointercancel` releases the control. Camera framing adapts so both fighters stay visible at phone aspect. Gamepad 0 merges with player 1, gamepad 1 is player 2 in hotseat. A disconnected pad yields `NO_INPUT`.

- [ ] Write failing tests: merge ORs fields; deadzone respected; empty axes and missing buttons yield `NO_INPUT`; rotate prompt true only for touch in portrait.
- [ ] Implement. `npm run check`, `npm run build`.
- [ ] Browser QA at 844x390 (touch emulation) and 390x844: rotate prompt shows in portrait; joystick plus button at once via multi-touch dispatch; HUD legible and no scrolling. State that a physical phone and gamepad were not tested if they were not. Commit `feat: add touch and gamepad input with responsive layout`.

## Task 19: Pause, options, title polish

**Files:**
- Create: `src/ui/screens/pause.ts`, `src/ui/screens/options.ts`
- Modify: `src/app/game.ts`, `src/ui/router.ts`, `src/ui/screens/title.ts`, `src/ui/styles.css`, `index.html`
- Test: `tests/ui/optionsModel.test.ts`

**Interfaces:**
- Produces: pure `clampVolume(value: number): number`, `pauseTransition(current, action)`. Pause screen: resume, options, quit. Options: master, music, and SFX sliders that persist and apply live, plus a controls reference for the active input device. Esc, gamepad Start, and an on-screen touch button toggle pause. Hidden tab auto-pauses and does not auto-resume.

- [ ] Write failing tests for `clampVolume` (NaN, below 0, above 100, fractional) and the pause state machine.
- [ ] Implement. `npm run check`, `npm run build`.
- [ ] Browser QA: pause and resume; timer frozen during pause (`__neta`); quit to menu then starting a new match leaks no renderer (`renderer.info` memory counts stable over 3 matches); volume persists after reload; simulated hidden tab pauses; visible focus on all controls; disclaimer visible on title and about. Commit `feat: add pause menu, options, and title polish`.

## Task 20: PWA and final verification

**Files:**
- Create: `public/manifest.webmanifest`, `public/sw.js`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `scripts/make-icons.mjs`, `src/app/registerSw.ts`, `README.md`
- Modify: `index.html`, `src/main.ts`, `vite.config.ts`, `NOTES.md`

**Interfaces:**
- Produces: installable PWA. The service worker precaches the built shell (Vite build emits a list of hashed assets into `sw.js` through a small build-step plugin in `vite.config.ts`) and is registered only in production builds. Bump the cache name by build hash, and remove old caches on activate. The icon is an original abstract glove-and-megaphone shape, drawn by the script with no external dependency.

README: run instructions, controls, architecture overview, disclaimer. Do not add other docs.

- [ ] Implement. `npm run check`, `npm run build`, `npm run preview`.
- [ ] Browser QA on preview: manifest loads with no errors and service worker activates; turn network offline through Playwright and reload, and the game still starts and plays a match. Screenshot to `docs/screenshots/final-*.png`.
- [ ] Full end-to-end pass from a clean `npm ci`: `npm run dev`, title, pick a fighter, play a full match against AI, results. NOTES.md checkpoint. Commit `feat: add PWA support and final docs`.

**PHASE 4 DEMO, then whole-branch review.**

---

# Revision 2 execution order

Owner direction changed the roster and added free 3D movement (see spec Revision 2). Order after Task 17: 21, 22, 19, 23, 24, 25, 18, 26, 27, 20, then final review. Task 18's joystick and buttons build on Task 25's controls. Task 20 remains the last build step.

## Task 21: Replace roster with the 14 parody fighters and new disclaimer

**Files:** Modify `src/core/data/fighters.ts`, `src/core/data/moves.ts`, `src/core/passives.ts` naming only where display names live, `src/core/progression.ts`, `src/ui/passiveCopy.ts`, `src/ui/copy.ts`, `index.html`, test files. Split data files if over 500 lines.

Fighter ids, names, and passive engines are in the spec's Revision 2 table. Same engine with a new display name; a passive's display name and one-line description are per fighter. Starters: `mody`, `rahool`, `kejri`, `akhil`, `cockroach`, `maya`. Lockable costs: `shaw` 300, `khargosh` 300, `tez` 300, `palti` 300, `cyber` 500, `autobhau` 500, `camera` 500, `anna` 500. Existing saves sanitise cleanly: unknown ids drop, bump `SaveData.version` to 2.

Move names: comic and about public political habits (rally, yatra, sit-in, press conference, slideshow, alliance U-turn, roadshow, manifesto, and so on). Every fighter has 2 signature combos, 2 finishers, a special, and a super, with unique names.

- [ ] Write failing tests: 14 unique ids in the table; every move exists; banned-word list covers real full names, parties, religion, caste, and legal terms; all 14 combos land from every connecting gap; balance round robin at `cm` with `SEED` 42 gives 25-75% for every fighter and a fighter from any one party does not top the table by more than noise; median round stays in 25-50 s; disclaimer verbatim on title, about, and footer; old-roster ids in a save are dropped.
- [ ] Implement, tune data only. `npm run check`, `npm run build`. Remove the saffron-hue guard (ruling R23 is reversed by the owner's direction: orange is now wanted) but keep the guard against a single fighter wearing the saffron, white, and green trio. Commit `feat: replace roster with parody party fighters`.

## Task 22: Caricature visuals for the 14

**Files:** Modify `src/core/data/fighters.ts` (visual), `src/render/costumes.ts`, `src/render/rigHair.ts`, `src/render/rigHead.ts`, `src/render/moveProps.ts`; test files.

Build each look from the spec table, with reference notes in `.superpowers/sdd/2026-11-06-neta-brawls/party-leaders-research.md`, whose "avoid" lists are binding. Use recognisable caricature, not portrait likeness. No party symbols, no religious markers, no text. Cockroach Convenor is a person in a comic cockroach costume with antennae and no real person's features. Props must be generic: megaphone, laptop, camera, muffler, scarf, walking stick for a yatra.

- [ ] Write failing tests: every fighter has distinct visual data; animation finite for all; prop mapping complete. Implement. `npm run check`, `npm run build`.
- [ ] Browser QA: contact sheet and silhouettes to `docs/screenshots/rev2-roster.png`; real select to `docs/screenshots/rev2-select.png`. Under 150 draw calls. Commit `feat: add caricature looks for the party roster`.

# Phase 6: Free 3D movement

Design: core gains depth `z` in 0..900 (`ARENA_DEPTH = 900`, `START_Z = 450`). Fighters are locked on to each other. Every attack fixes its direction at start. Hits and zones are oriented floor boxes along that direction: forward reach as today, plus lateral half-depth (`HIT_HALF_DEPTH = 70`), tested against a circular hurtbox of radius 40 by integer projection. Direction vectors are scaled by 1000 and computed with an integer square root, no trigonometry. When both fighters share a `z`, every outcome must equal the side-view game's numbers, so existing tests stay meaningful.

## Task 23: Core 3D movement and hits

**Files:** Create `src/core/geometry.ts`. Modify `src/core/types.ts`, `physics.ts`, `attacks.ts`, `telegraphs.ts`, `rounds.ts`, `match.ts`, `constants.ts`; tests.

**Interfaces:** `InputFrame` gains `up`, `down`. `FighterState` gains `z`, `velocityZ`, `knockbackZ`, `facingX`, `facingZ` (scaled by 1000), kept alongside `facing`. `ActiveAttack` gains `dirX`, `dirZ`. `Telegraph` gains `originX`, `originZ`, `dirX`, `dirZ`, `near`, `far`, `halfDepth`. Pure `isqrt(n)`, `direction(fromX, fromZ, toX, toZ)`, `boxHitsCircle(...)`.

- [ ] Write failing tests: diagonal speed is no faster than straight within integer rounding; stays in arena on both axes; circles never overlap; lock-on updates when not attacking and holds during an attack; sidestep avoids a committed attack and a zone; a same-`z` scenario reproduces today's damage and timing for punch, kick, chain, and zone; knockback pushes along the attack direction and stops at walls in both axes; mirror symmetry through the arena centre; replay determinism, re-record the golden hash with the reason in the commit message; `isqrt` table including 0 and large values.
- [ ] Implement. `npm run check`, `npm run build` (renderer may use `z` minimally). Commit `feat: add free 3D movement to the core`.

## Task 24: AI and balance in 3D

**Files:** Modify `src/core/ai/ai.ts`, `src/core/ai/reaction.ts`, `tests/core/scriptedHuman.ts`, balance and ladder tests.

- [ ] Write failing tests: AI closes distance in both axes; lower tiers rarely sidestep and upper tiers do; dodge leaves a zone laterally; all existing ladder, balance, median round-length, and human-beats-tier thresholds hold unchanged; no AI corner pinning loop: a fighter is not stuck against a wall for more than 5 s in AI-vs-AI. Implement, tune data or AI only. Commit `feat: teach AI to fight in 3D`.

## Task 25: Camera, controls, and rendering for 3D

**Files:** Modify `src/render/matchView.ts`, `src/render/viewMath.ts`, `src/render/arena.ts`, `src/render/telegraphView.ts`, `src/render/fx.ts`, `src/input/keyboard.ts`, `src/ui/screenKeys.ts`, `src/ui/copy.ts`; tests.

Controls: W up, S down, A left, D right, Space jump (world axes; W is no longer jump). Hotseat P2: arrows move, Right Ctrl or Enter jump. On-screen D-pad gains S and a separate jump button. Camera: tilted about 30 degrees, follows the midpoint and zooms to keep both fighters framed, with limited yaw so controls never invert. Stage becomes a full arena floor that fighters roam, with crowd on the sides. Fighters turn to their facing vector. Zones render as true oriented boxes.

- [ ] Write failing tests: camera frames both fighters for all position pairs and aspect ratios, zoom limits hold, smoothing is frame-rate independent; new key layouts; screen key slots; zone corners match core geometry. Implement. `npm run check`, `npm run build`.
- [ ] Browser QA with real keys: walk all four directions, sidestep a special, land a chain off-axis, full match. Screenshot `docs/screenshots/rev2-3d.png`. Commit `feat: add 3D camera and controls`.

## Task 26: Realistic lighting and materials

**Files:** Modify `src/render/toon.ts` or replace with `src/render/materials.ts`, `src/render/arena.ts`, `arenaProps.ts`, `crowd.ts`, `matchView.ts`; create `src/render/lighting.ts`.

Physically based materials with procedural textures for floor and fabric, shadow-casting key light, soft fill, tone mapping, a procedural environment map, and an evening rally stage. Caricature proportions stay; no photoreal faces. Outlines are dropped or softened to suit. Budget: at most 150 draw calls and 150k triangles.

- [ ] Write failing tests for pure quality-tier config. Implement. Browser QA: `docs/screenshots/rev2-realistic.png`, check guardrails and that telegraphs and fighters remain readable. Commit `feat: add realistic lighting and materials`.

## Task 27: Smoothness: no hanging or buffering

**Files:** Create `src/render/quality.ts`, `src/app/loading.ts`; modify `src/main.ts`, `src/app/flow.ts`, `src/render/matchView.ts`, `vite.config.ts`.

Adaptive quality: measure frame time over a rolling window and step resolution, shadows, and crowd density down or up with hysteresis, pure and tested. Compile shaders and build match assets before the round starts, behind a short loading screen, with no first-hit hitch: pool every effect and prop. Split Three.js into its own chunk and lazy-load what the title does not need, so the title appears fast. The simulation stays fixed-step and independent of the frame rate. Avoid per-frame allocations in hot render paths.

- [ ] Write failing tests: quality steps down after sustained slow frames, up after sustained fast ones, no oscillation on a mixed trace.
- [ ] Measure on this machine's real GPU if possible, by launching a headed or GPU-enabled Chromium against the production build (`npm run preview`). Report frame time p50, p95, p99, longest frame, and input-to-first-frame for a full match, plus time to title and time from Fight to first frame, with renderer string proving which GPU ran. Targets: p95 under 16.7 ms on this GPU, no frame over 100 ms after the round starts. If real-GPU launch is impossible, say so plainly. Commit `perf: add adaptive quality and preloading`.

# Revision 3: match types and custom fighters

Execution order after Task 17 is now: 21, 22, 30, 28, 19, 23, 24, 25, 29, 18, 26, 27, 20, then final review.

## Task 30: Create your own fighter

**Files:** Create `src/core/customFighter.ts`, `src/ui/screens/creator.ts`, `src/ui/creator.css`. Modify `src/core/types.ts`, `src/core/match.ts`, `src/core/data/fighters.ts`, `src/core/progression.ts`, `src/ui/screens/characterSelect.ts`, `src/ui/selectModel.ts`, `src/render/rig.ts`.

**Interfaces:** `CustomFighterSpec { id: string; name: string; style: string; visual: FighterVisual }`, where `style` is an existing fighter id supplying moves, combos, passive, and stats, so custom fighters are balanced by construction. `buildCustomDef(spec): FighterDef`, `sanitizeCustomSpec(raw): CustomFighterSpec | null`. `MatchConfig` gains resolved definitions and `MatchState` carries `defs: [FighterDef, FighterDef]`, so the core stays pure with no global registry and state stays serialisable. `SaveData.customFighters`, max `MAX_CUSTOM_FIGHTERS = 6`, version bumped. Names are 1 to 16 characters, trimmed, control characters stripped, and always rendered as text, never as HTML.

Creator flow: reached from character select by a "Create your own" tile. One fighter at a time: name, build, head size, skin tone, hair, facial hair, glasses, outfit colours from a palette, prop from a generic list, fighting style. Live 3D preview. Save, edit, or delete. All options come from fixed lists, with no image upload and no logos or text on clothing. Works with keyboard, mouse, and touch.

- [ ] Write failing tests: build from spec for every style; sanitise rejects bad ids, oversize, wrong types, and unknown options; save round trip and the cap; custom fighter plays a full AI match through `stepMatch` deterministically; a stale style id is dropped safely. Implement. `npm run check`, `npm run build`.
- [ ] Browser QA: create a fighter, reload, pick it, finish a match, edit it, delete it, try a name containing HTML. Screenshot `docs/screenshots/rev3-creator.png`. Commit `feat: add custom fighter creator`.

## Task 28: Match type menu, arenas, Rally Rumble, Tournament

**Files:** Create `src/core/matchTypes.ts`, `src/core/tournament.ts`, `src/core/rumble.ts`, `src/ui/screens/matchType.ts`, `src/ui/screens/bracket.ts`, `src/render/arenas/*.ts`. Modify `src/app/flow.ts`, `src/render/arena.ts`, `src/core/progression.ts`, `src/ui/copy.ts`.

**Interfaces:** `MatchTypeId = 'classic' | 'rally' | 'lastman' | 'nomans' | 'tlc' | 'tournament'`. `MATCH_TYPES` holds display name, one-line rule, arena id, hotseat availability. Flow: main menu, then match type, then difficulty, then select. Arena ids and themes: `rallyGround` (classic), `packedRally` (rally), `countingHall` (lastman), `monsoonStage` (nomans), `assemblyHall` (tlc), `debateStudio` (tournament). All original, with no real buildings, emblems, flags, or logos. `lastman`, `nomans`, and `tlc` show as coming soon until Task 29.

Rally Rumble: pure sequence state over 1v1 matches: 5 opponents with health carried forward, a small heal between, meters kept. Tournament: pure single-elimination bracket of 8, seeded, 3 rounds, difficulty rises by round, AI-vs-AI results decided by core simulation or by a seeded coin that is documented. Fair across parties. Approval rewards per type, added to the save; hotseat awards none.

- [ ] Write failing tests: bracket seeded and deterministic, always 7 matches, correct winners advance, player elimination ends the run; rumble health carry and win or lose conditions; each match type has an arena; rewards. Implement. `npm run check`, `npm run build`.
- [ ] Browser QA: play Classic, a Rally Rumble to its end, and a Tournament round, each with its own background. Screenshots to `docs/screenshots/rev3-arena-*.png`. No leaks on arena swap. Commit `feat: add match types, arenas, rumble, and tournament`.

## Task 29: Last Man Standing, No Man Standing, TLC

**Files:** Create `src/core/modes/lastMan.ts`, `src/core/modes/noMans.ts`, `src/core/modes/tlc.ts`, `src/render/itemsView.ts`. Modify `src/core/match.ts`, `src/core/rounds.ts`, `src/core/types.ts`, `src/core/ai/ai.ts`, `src/render/matchView.ts`, `src/ui/hud.ts`.

**Rules:** `MatchState.rules` selects the mode from `createMatch`, and classic behaviour stays byte-identical. Last Man Standing: no timer; at 0 health the fighter falls and a 10-second count runs; repeated presses shorten the rise; rising restores 30%, then 20%, then 10% of max health; a failed count loses; if both are down, the first to rise wins. No Man Standing: one fall, no timer; the safe floor shrinks in steps over 90 s, and outside it a fighter takes 2 health per tick; a double KO is a draw titled "No man standing". TLC: one fall, no timer; items spawn from the seeded RNG at fixed intervals; walking over a chair or ladder picks it up: chair gives +40% damage for 3 hits, ladder gives +40 reach for 3 hits; a table sits on the floor and a fighter knocked into it takes 100 damage and breaks it. Items are in serialisable state. No one-hit KOs, and all slapstick.

- [ ] Write failing tests per mode, including determinism, mirror fairness, AI finishes every mode with no hang (a bounded tick budget for all modes), and classic golden unchanged. Implement. `npm run check`, `npm run build`.
- [ ] Browser QA: play each to its end with real keys. Enable them in the menu. Commit `feat: add last man standing, no man standing, and TLC`.

# Phase 5: on request only

Tournament, boss, Rally Rumble, online rooms. Not planned here.

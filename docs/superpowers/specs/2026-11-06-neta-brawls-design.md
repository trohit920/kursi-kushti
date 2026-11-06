# Neta Brawls: Design

Status: derived from the owner's brief. The owner skipped the design interview and asked for the
build to start, with a demo at the end of each phase. Items marked "builder's call" were not
decided by the owner and can be changed.

## Intent

A real, playable browser game: a comedic arena brawler satirising the tropes of Indian politics
through invented archetypes. Readable depth, quick rounds, gentle absurd humour. Success means
`npm run dev`, pick a fighter, play a full match against the AI, and laugh.

## Hard content guardrails

- Parody archetypes with invented names. No real names, photos, or likenesses, and no name or trait
  that points at one identifiable person (no references to any real politician's catchphrases,
  body measurements, biography, or scandals).
- No real party logos, election symbols, flags, or national or religious imagery.
- No jokes or visual markers about religion, caste, region, language group, or any protected group.
  Fighter names avoid surnames, since Indian surnames can signal caste or community.
- Nothing that reads as incitement to real-world violence or hatred. Humour targets generic political
  habits: speeches, red tape, ribbon cuttings, committees, manifestos, press conferences.
- The disclaimer is visible on the title screen and About screen, and in the page footer outside a
  match: "Fictional satire. Names, characters and events do not represent real people, parties,
  opinions, or facts."
- The game takes the genre and mechanics of Italian Brawls as inspiration only. Its name, characters,
  art, music, and arenas are original.

## Gameplay

Side-view 1v1 arena, 60 second rounds, best of 3, KO or higher health at time-out.

Controls: move, jump, punch, kick, special, super, parry (hold), pause.

- Three quick connecting hits form a chain. Each fighter has 2 signature three-button sequences whose
  third hit becomes a guard-breaking finisher.
- Special meter recharges over time and lights up when ready. Super meter fills from dealing and taking
  damage and turns gold at 100%.
- Holding parry blocks with chip damage. Starting the parry just before impact is a perfect block:
  no damage, attacker stunned, bonus super.
- Specials and supers show ground warning zones before landing, so they can be dodged or perfect-blocked.

### Roster (8; builder's call on all names)

| Archetype | Name | Passive |
|---|---|---|
| Firebrand Orator | Bhashan Bhaiya | On a Roll: unanswered hits stack damage |
| Technocrat CM | Dr. Dashboard | Firewall Patch: a shield that recharges on cooldown |
| Strongman | Dada Dumdaar | Thick Skin: less damage taken, periodic no-flinch, slower walk |
| Dynast Heir | Chhote Sahab | Family Seat: survives one lethal hit per match |
| Regional Satrap | Ilaka Supremo | Home Turf: more damage on their home half of the arena |
| Bureaucrat-Turned-Neta | File Babu | Red Tape: landed hits slow the opponent |
| Student Leader | Canteen Neta | Hostel Hustle: faster and quicker special recharge, less health |
| Film-Star Politician | Retake Raja | Retake: wider perfect-block window, bigger perfect-block reward |

Bhashan Bhaiya and Dr. Dashboard are built first and are always unlocked, with File Babu and
Canteen Neta. The other four unlock through Approval points or by beating them.

### Modes in the MVP

1v1 against AI on the difficulty ladder Panchayat, MLA, CM, PM, and local 2-player hotseat.
Tournament, boss, Rally Rumble, and online PvP belong to phase 5, built only on request.

### Progression (local only)

Approval points from match results, unlocks, a local leaderboard, and a versioned save in
localStorage. If storage is blocked or corrupt, the game still runs.

## Technical decisions

- TypeScript with Vite. **Three.js replaces the Phaser 3 suggested in the brief** (builder's call): the
  owner prefers 3D avatars when possible and Phaser has no real 3D.
- Fighters are chunky jointed 3D figures with big heads and toon shading, generated in code. The owner
  has no Tencent or Mixamo assets. The renderer sits behind a seam, so glTF models can replace them later.
- A deterministic core in `src/core` has no DOM or Three.js dependency, uses a fixed 60 Hz step, a seeded
  RNG, integer arithmetic, and serialisable state, so online netcode could be added later. Netcode is
  not built.
- DOM for HUD and menus, for accessibility (visible focus) and simplicity.
- Audio is synthesised with Web Audio, so it needs no licensed assets.
- PWA with a hand-written manifest and service worker.
- Keyboard: A/D move, W or Space jump, J punch, K kick, L special, I super, Left Shift parry, Esc pause.
  Hotseat player 2: arrows, comma punch, period kick, slash special, semicolon super, Right Shift parry.
  Also on-screen touch controls and the Gamepad API. Prefers-reduced-motion is respected.

## Brief interpretation

Parts of the pasted brief were cut off. The following are readings of those passages (builder's call):
finishers are the third hit of a signature sequence; "perfect-block abilities" means the timed parry;
telegraphs apply to specials and supers; phase 3 expands the roster to all 8.

## Non-goals for this build

Online play, accounts, cloud saves, 4-player modes, tournament, boss, external art pipelines, monetisation.

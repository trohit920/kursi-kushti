# Neta Brawls: Design

Status: derived from the owner's brief. The owner skipped the design interview and asked for the
build to start, with a demo at the end of each phase. Items marked "builder's call" were not
decided by the owner and can be changed.

## Revision 2 (owner direction, 2026-11-06)

This section supersedes anything below that conflicts with it.

- The owner replaced the invented archetypes with parody caricatures of real party leaders, resembling them "not exactly but a little". The 14 fighters are in the table below, and the original 8 are retired.
- Still forbidden: real names, photos in the game, photoreal likenesses of real people, party logos, election symbols, flags, religious attire or markers, jokes about religion, caste, or region, claims about health, family, or legal cases, and any incitement to real-world violence or hatred. Humour targets public political habits. Party colours are allowed. No party is favoured in stats or copy.
- Disclaimer, verbatim, replacing the earlier wording: "Parody for fun. Caricatures of public figures. Events are fictional, and no person or party has endorsed this game."
- Local use for now. A lawyer's read is advised before public release.
- Combat becomes free 3D movement in the arena. "Realistic" means realistic lighting, shadows, materials, and stage, with caricature proportions kept (builder's call on the no-photoreal limit).
- Experience goal from the owner: "best play experience with no hanging and buffering".

| Colour | Fighter (id) | Parody of | Look | Passive |
|---|---|---|---|---|
| BJP orange | Mitron Mody (`mody`) | Modi | White beard, half-sleeve kurta, jacket | On a Roll |
| BJP orange | Shaw Saheb (`shaw`) | Amit Shah | Stocky, light kurta, glasses | Home Turf |
| Congress light blue | Yatra Rahool (`rahool`) | Rahul Gandhi | Short beard, T-shirt | Hostel Hustle, renamed Long Walk |
| Congress light blue | Gavel Saheb (`gavel`) | Kharge | White hair, clean-shaven, glasses, white kurta and shawl | Thick Skin engine, shown as Veteran |
| SP red and green | Lal Topi Akhil (`akhil`) | Akhilesh Yadav | Red cap, kurta and jacket, tall | Home Turf |
| AAP sky blue | Muffler Kejri (`kejri`) | Kejriwal | Moustache, thin glasses, muffler | Red Tape, renamed Dharna |
| CJP brown | Cockroach Convenor (`cockroach`) | Party mascot, no real person | Cockroach costume, lazy posture | Family Seat, renamed Unkillable |
| RJD green | Tez Bhaiya (`tez`) | Tejashwi Yadav | Tall, athletic, short beard, stole | On a Roll |
| JD(U) green | Palti Babu (`palti`) | Nitish Kumar | Grey hair, slim, light kurta | Retake, renamed U-Turn |
| BSP blue | Maya Behen (`maya`) | Mayawati | Bobbed hair, spectacles, salwar-kameez | Retake, renamed Command |
| TDP yellow | Cyber Babu (`cyber`) | Naidu | Glasses, white shirt, laptop | Firewall Patch |
| Shiv Sena orange | Ribbon Bhau (`ribbon`) | Shinde | Short beard, stocky | Thick Skin |
| Sena (UBT) dark orange | Camera Saheb (`camera`) | Uddhav Thackeray | Grey hair, glasses, camera | Red Tape, renamed Flash |
| DMK black and red | Scarf Anna (`anna`) | Stalin | Grey moustache, glasses, white shirt, black-red scarf | Home Turf |

## Revision 3 (owner direction, 2026-11-06)

- The player chooses a match type, and the background changes with it: Rally Rumble, Last Man Standing, No Man Standing, TLC, and Tournament, plus Classic best of 3 (builder's call to keep it). Rules and arenas are in plan Tasks 28 and 29. Rally Rumble is sequential 1v1, not 4 on stage.
- Players can create their own fighter, one at a time, from fixed option lists, with a fighting style copied from an existing fighter. No photo upload.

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

## Revision 4 (owner direction, 2026-11-07)

- The owner asked for a shareable public link for feedback, so the "local use" line in Revision 2 no longer describes the current state. A lawyer's read is still advised before wider release.
- AI difficulty is easier on request: Panchayat and MLA are beginner tiers.
- Faces are stylised caricatures on sculpted code-built heads for all 13 leaders. No photos or photo textures are in the game. Early face numbers were tuned against gridded reference crops, a method since stopped and recorded in the code headers; the owner has been told.
- The game plays in both orientations on phones, and 2 Players works by touch on one screen.

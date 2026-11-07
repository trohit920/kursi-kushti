/**
 * Plain-data types shared by the deterministic core: inputs, fighters, events and match state.
 * Everything here is JSON-serialisable; later tasks extend these shapes with more fields.
 */

import type { FaceSculpt } from './faceTypes';
import type { FloorItemKind, HeldItemKind, MatchRules } from './modes/modeTypes';

/** One tick of controller state for one fighter. */
export interface InputFrame {
  left: boolean;
  right: boolean;
  /** Walk toward lower z. */
  up: boolean;
  /** Walk toward higher z. */
  down: boolean;
  jump: boolean;
  punch: boolean;
  kick: boolean;
  special: boolean;
  super: boolean;
  parry: boolean;
}

/** An input frame with nothing pressed. */
export const NO_INPUT: InputFrame = {
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  punch: false,
  kick: false,
  special: false,
  super: false,
  parry: false,
};

/** A button that starts an attack; the other buttons are handled by later tasks. */
export type AttackButton = 'punch' | 'kick';

/** What a fighter is currently doing. */
export type FighterAction =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'attack'
  | 'hitstun'
  | 'blockstun'
  | 'block'
  | 'guardBroken'
  | 'ko';

/** Ground warning zone of a special or super: where on the floor the move will land. */
export interface ZoneDef {
  /** Offset from the attacker centre along facing, in world units. */
  offset: number;
  /** Width extending forward from the offset, in world units. */
  width: number;
}

/** Static definition of one attack; durations are in ticks, distances in world units. */
export interface MoveDef {
  id: string;
  /** Comic display name shown to players. */
  name: string;
  kind: 'light' | 'finisher' | 'special' | 'super';
  startup: number;
  active: number;
  recovery: number;
  damage: number;
  hitstun: number;
  blockstun: number;
  reach: number;
  knockback: number;
  guardBreak: boolean;
  zone: ZoneDef | null;
}

/** A remembered attack press: the button and the ticks it stays fresh. */
export interface AttackBuffer {
  button: AttackButton;
  ticksLeft: number;
}

/** An attack in progress; frame counts ticks since the attack started. */
export interface ActiveAttack {
  moveId: string;
  frame: number;
  hasHit: boolean;
  connected: boolean;
  /** True once this attack broke a guard; the attacker then recovers longer. */
  brokeGuard: boolean;
  /** Direction the attack points, scaled by 1000 and fixed when the attack starts. */
  dirX: number;
  dirZ: number;
}

/** A tuned signature sequence: three buttons whose third hit becomes a finisher. */
export interface SignatureCombo {
  sequence: [AttackButton, AttackButton, AttackButton];
  finisherMoveId: string;
}

/** Every passive ability in the roster. */
export type PassiveId =
  | 'onARoll'
  | 'firewallPatch'
  | 'thickSkin'
  | 'familySeat'
  | 'homeTurf'
  | 'redTape'
  | 'hostelHustle'
  | 'retake';

/** Mutable passive-ability state of one fighter; unused fields stay at their starting values. */
export interface PassiveState {
  /** On a Roll: consecutive unanswered hits, 0 to ROLL_MAX_STACKS. */
  rollStacks: number;
  /** Firewall Patch: damage the shield can still absorb. */
  shieldHp: number;
  /** Firewall Patch: ticks until a broken shield returns; 0 while not recharging. */
  shieldCooldown: number;
  /** Thick Skin: ticks until the no-flinch armour is ready again; 0 when it is ready. */
  armorCooldown: number;
  /** True once the one-use Family Seat save has been spent; it stays spent for the whole match. */
  usedFamilySeat: boolean;
  /** Red Tape: ticks of walking slow left on the fighter. */
  slowTicks: number;
}

/** Full simulation state of one fighter. */
export interface FighterState {
  id: string;
  x: number;
  y: number;
  /** Position across the arena depth, in world units. */
  z: number;
  velocityX: number;
  velocityY: number;
  velocityZ: number;
  /** Knockback displacement of the coming tick on the x axis, in world units. */
  knockbackX: number;
  /** Knockback displacement of the coming tick on the z axis, in world units. */
  knockbackZ: number;
  /** Knockback speed left along its line, in world units per tick; 0 when there is none. */
  knockbackSpeed: number;
  /** Line the knockback travels along, scaled by 1000; an axis stopped by a wall is zeroed. */
  knockbackDirX: number;
  knockbackDirZ: number;
  /** Side-view facing derived from facingX, for the render. */
  facing: 1 | -1;
  /** Lock-on direction, scaled by 1000; held during an attack and in stun. */
  facingX: number;
  facingZ: number;
  grounded: boolean;
  health: number;
  maxHealth: number;
  action: FighterAction;
  actionTicks: number;
  attack: ActiveAttack | null;
  previousInput: InputFrame;
  /** Special meter, 0 to SPECIAL_MAX; refills over time and resets each round. */
  special: number;
  /** Super meter, 0 to SUPER_MAX; fills from damage dealt and taken and carries over rounds. */
  super: number;
  /** Buttons of the attacks started in the current chain, oldest first. */
  chain: AttackButton[];
  /** Idle ticks left before the chain is dropped; counts down only while not attacking. */
  chainTicksLeft: number;
  /** A press made during a connected attack, waiting for the attack to allow a cancel. */
  bufferedButton: AttackButton | null;
  /** An attack press made while stunned or recovering, fired on the first free tick if still fresh. */
  attackBuffer: AttackBuffer | null;
  /** Hits landed on the opponent since they were last free of hitstun. */
  comboHits: number;
  /** Ticks parry has been held since the press that began the block, capped just past the perfect-block timing. */
  parryHeldTicks: number;
  /** Ticks left in which a fresh parry press earns no perfect window; counts down every tick. */
  parryLockoutTicks: number;
  /** True while a hit landing now would be a perfect block (the press is within the window). */
  perfectWindow: boolean;
  /** Passive ability state; reset every round. */
  passive: PassiveState;
}

/** One resolved hit, computed before any state changes are applied. */
export interface Hit {
  attacker: 0 | 1;
  defender: 0 | 1;
  move: MoveDef;
  /** Direction of the hit, scaled by 1000; knockback follows it. */
  dirX: number;
  dirZ: number;
  /** Damage after the attacker's passive scaling, before guard and shield. */
  damage: number;
}

/** Colours of a fighter's model, as 0xRRGGBB numbers. */
export interface FighterPalette {
  skin: number;
  hair: number;
  /** Sleeves and shirt front. */
  shirt: number;
  /** Waistcoat or vest over the torso. */
  vest: number;
  trousers: number;
  shoes: number;
  /** Cape, stole or scarf cloth, for the fighters that wear one. */
  drape: number;
  /** Second cloth colour: the plain cap, scarf bands and costume trim. */
  accent: number;
}

/** Outline of the hair on a fighter's head. */
export type HairStyle =
  | 'quiff'
  | 'sidePart'
  | 'shaved'
  | 'floppy'
  | 'receding'
  | 'combed'
  | 'spiky'
  | 'mane'
  | 'swept'
  | 'bob'
  | 'tousled'
  | 'cotton'
  | 'crew'
  | 'underCap'
  | 'hooded';

/** Shape of a beard, if any; a beard grows in the hair colour. */
export type BeardStyle = 'none' | 'short' | 'full';

/** Shape of a moustache, if any. */
export type MoustacheStyle = 'none' | 'trim' | 'curved' | 'handlebar';

/** Set of the eyebrows. */
export type BrowStyle = 'angry' | 'raised' | 'bushy' | 'worried';

/** Set of the mouth. */
export type MouthStyle = 'flat' | 'open' | 'smirk';

/** How the arms are covered: fitted sleeves, half sleeves, or bare arms. */
export type SleeveStyle = 'fitted' | 'half' | 'none';

/** How far a shirt or kurta falls below the waist; always well above the ankle. */
export type HemStyle = 'none' | 'hip' | 'kurta' | 'kameez';

/** Cut of the trousers: straight, or the loose gathered cut of a salwar. */
export type LegCut = 'straight' | 'baggy';

/** Neutral costume pieces and props a fighter always has on. */
export type WornProp =
  | 'spectacles'
  | 'thinGlasses'
  | 'sunglasses'
  | 'headset'
  | 'cape'
  | 'fileStack'
  | 'laptop'
  | 'beltMegaphone'
  | 'beltGavel'
  | 'beltScissors'
  | 'beltBottle'
  | 'teeShirt'
  | 'plainCap'
  | 'muffler'
  | 'closedJacket'
  | 'stole'
  | 'bandedScarf'
  | 'dupatta'
  | 'neckCamera'
  | 'bugHood'
  | 'bugShell';

/** Comic props that appear only during a special or a super. */
export type MoveProp =
  | 'megaphone'
  | 'floatingCharts'
  | 'flyingFiles'
  | 'giantScissors'
  | 'walkingStick'
  | 'roadSign'
  | 'whiteboard'
  | 'toyVan'
  | 'gavel'
  | 'bench'
  | 'chair'
  | 'couch'
  | 'bugSwarm'
  | 'pressMic'
  | 'lectern'
  | 'cricketBat'
  | 'bigCamera'
  | 'photoBook'
  | 'longScarf';

/** What every fighter's model has, whichever head it wears. */
export interface FigureLook {
  /** Torso width in world units. */
  torsoWidth: number;
  /** Torso height in world units. */
  torsoHeight: number;
  /** Shoulder to fist length in world units. */
  armLength: number;
  /** Hip to ankle length in world units. */
  legLength: number;
  /** Limb thickness in world units. */
  limbRadius: number;
  /** Head size relative to the base head, in percent. */
  headScalePct: number;
  palette: FighterPalette;
  sleeves: SleeveStyle;
  hem: HemStyle;
  legCut: LegCut;
  worn: readonly WornProp[];
  /** Prop that appears in the special, or null when the body does the work. */
  specialProp: MoveProp | null;
  /** Prop that appears in the super, or null when the body does the work. */
  superProp: MoveProp | null;
}

/** A figure with the plain sphere head: the costumed mascot and a player's creations. */
export interface PlainLook extends FigureLook {
  hair: HairStyle;
  beard: BeardStyle;
  moustache: MoustacheStyle;
  brows: BrowStyle;
  mouth: MouthStyle;
  face?: undefined;
}

/** A leader with a sculpted head, whose face data alone decides how it looks. */
export interface SculptedLook extends FigureLook {
  face: FaceSculpt;
}

/** Plain-data look of a fighter's model; the render layer reads it, the core never renders it. */
export type FighterVisual = PlainLook | SculptedLook;

/** Static definition of one fighter: tuning, signature moves and model look. */
export interface FighterDef {
  id: string;
  name: string;
  /** Short one-word label for the narrow select tiles. */
  tileLabel: string;
  archetype: string;
  passive: PassiveId;
  /** Display name of the passive for this fighter; the engine id stays in `passive`. */
  passiveName: string;
  /** One-line description of the passive for this fighter. */
  passiveLine: string;
  maxHealth: number;
  /** Walking speed in world units per tick. */
  walkSpeed: number;
  /** Special meter gained per fight tick. */
  specialRecharge: number;
  /** A parry pressed at most this many ticks before impact is a perfect block. */
  perfectWindowTicks: number;
  /** Super meter earned by a perfect block. */
  perfectSuperBonus: number;
  combos: [SignatureCombo, SignatureCombo];
  specialMoveId: string;
  superMoveId: string;
  visual: FighterVisual;
  /**
   * Roster fighter whose pose set this fighter borrows; absent for roster fighters, which use
   * their own. Custom fighters set it to the fighting style they were built on.
   */
  styleId?: string;
}

/** A ground warning: the oriented floor box a special or super will hit, fixed when the move starts. */
export interface Telegraph {
  owner: 0 | 1;
  moveId: string;
  /** Attacker position when the move started, in world units. */
  originX: number;
  originZ: number;
  /** Direction of the box, scaled by 1000. */
  dirX: number;
  dirZ: number;
  /** Start of the box along its direction, in world units; negative reaches behind the origin. */
  near: number;
  /** End of the box along its direction, in world units. */
  far: number;
  /** Half the box's size across its direction, in world units. */
  halfDepth: number;
  /** Left edge of the box on x in world units, clipped to the arena; for the side-view render. */
  x0: number;
  /** Right edge of the box on x in world units, clipped to the arena; for the side-view render. */
  x1: number;
  /** Absolute match tick of the first active frame. */
  activeTick: number;
  /** Absolute match tick after the last active frame; the warning is gone from this tick on. */
  endTick: number;
}

/** Something that happened during a step, for audio and visual feedback; later tasks add members. */
export type GameEvent =
  | { type: 'roundStart' }
  | { type: 'ko'; fighter: 0 | 1 }
  | { type: 'roundEnd'; winner: 0 | 1 | null }
  | { type: 'matchEnd'; winner: 0 | 1 | null }
  | {
      type: 'hit';
      attacker: 0 | 1;
      defender: 0 | 1;
      moveId: string;
      damage: number;
      x: number;
      y: number;
      /** Depth of the defender when the hit landed, in world units. */
      z: number;
      blocked: boolean;
    }
  | {
      type: 'block';
      attacker: 0 | 1;
      defender: 0 | 1;
      moveId: string;
      /** Chip damage dealt through the block. */
      damage: number;
      x: number;
      y: number;
      /** Depth of the defender when the hit was blocked, in world units. */
      z: number;
    }
  | { type: 'perfectBlock'; defender: 0 | 1 }
  | { type: 'guardBreak'; defender: 0 | 1 }
  | { type: 'specialStart'; fighter: 0 | 1 }
  | { type: 'superStart'; fighter: 0 | 1 }
  | { type: 'passive'; player: 0 | 1; passive: PassiveId }
  | { type: 'fighterRise'; fighter: 0 | 1; health: number }
  | { type: 'countTick'; fighter: 0 | 1; seconds: number }
  | { type: 'floorWarning'; step: number }
  | { type: 'floorShrink'; step: number }
  | { type: 'itemSpawn'; item: FloorItemKind; x: number; z: number }
  | { type: 'itemPickup'; fighter: 0 | 1; item: HeldItemKind }
  | { type: 'itemSpent'; fighter: 0 | 1; item: HeldItemKind }
  | { type: 'tableBreak'; fighter: 0 | 1; x: number; z: number; damage: number }
  | ({ type: 'telegraph' } & Telegraph);

/** High-level stage of a match. */
export type MatchPhase = 'intro' | 'fight' | 'roundEnd' | 'matchEnd';

/** Full simulation state of a match. */
/** What a fighter brings into a fight from the one before it in a run. */
export interface CarriedFighter {
  health: number;
  special: number;
  super: number;
  usedFamilySeat: boolean;
}

export interface MatchState {
  /** Rounds this match is limited to; absent means the normal MAX_ROUNDS. */
  maxRounds?: number;
  /** Which rules this match runs under, with whatever state they keep. */
  rules: MatchRules;
  tick: number;
  seed: number;
  rngState: number;
  phase: MatchPhase;
  phaseTicks: number;
  round: number;
  roundTicksLeft: number;
  roundWins: [number, number];
  winner: 0 | 1 | null;
  isDraw: boolean;
  fighters: [FighterState, FighterState];
  /** Static definitions of the two fighters, fixed for the whole match; stepping reads these. */
  defs: [FighterDef, FighterDef];
  /** Ground warnings of specials and supers in progress. */
  telegraphs: Telegraph[];
  events: GameEvent[];
}

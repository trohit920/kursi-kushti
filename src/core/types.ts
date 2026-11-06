/**
 * Plain-data types shared by the deterministic core: inputs, fighters, events and match state.
 * Everything here is JSON-serialisable; later tasks extend these shapes with more fields.
 */

/** One tick of controller state for one fighter. */
export interface InputFrame {
  left: boolean;
  right: boolean;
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
  jump: false,
  punch: false,
  kick: false,
  special: false,
  super: false,
  parry: false,
};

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

/** Ground warning zone of a special or super; Task 9 fills in the zone logic. */
export interface ZoneDef {
  /** Offset from the attacker centre along facing, in world units. */
  offset: number;
  /** Width extending forward from the offset, in world units. */
  width: number;
}

/** Static definition of one attack; durations are in ticks, distances in world units. */
export interface MoveDef {
  id: string;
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

/** An attack in progress; frame counts ticks since the attack started. */
export interface ActiveAttack {
  moveId: string;
  frame: number;
  hasHit: boolean;
  connected: boolean;
}

/** Full simulation state of one fighter. */
export interface FighterState {
  id: string;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  knockbackX: number;
  facing: 1 | -1;
  grounded: boolean;
  health: number;
  maxHealth: number;
  action: FighterAction;
  actionTicks: number;
  attack: ActiveAttack | null;
  previousInput: InputFrame;
}

/** Colours of a fighter's model, as 0xRRGGBB numbers. */
export interface FighterPalette {
  skin: number;
  hair: number;
  /** Sleeves and shirt front. */
  shirt: number;
  /** Waistcoat over the torso. */
  vest: number;
  trousers: number;
  shoes: number;
}

/** Plain-data look of a fighter's model; the render layer reads it, the core never renders it. */
export interface FighterVisual {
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
  moustache: boolean;
  spectacles: boolean;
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
      blocked: boolean;
    };

/** High-level stage of a match. */
export type MatchPhase = 'intro' | 'fight' | 'roundEnd' | 'matchEnd';

/** Full simulation state of a match. */
export interface MatchState {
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
  events: GameEvent[];
}

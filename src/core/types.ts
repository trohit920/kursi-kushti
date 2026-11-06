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

/** Placeholder for an in-progress attack; Task 3 defines its fields. */
export interface ActiveAttack {
  kind: string;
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

/** Something that happened during a step, for audio and visual feedback; later tasks add members. */
export type GameEvent = { type: 'roundStart' };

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

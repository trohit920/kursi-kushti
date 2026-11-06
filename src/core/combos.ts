/**
 * Combo chain rules as pure helpers: which move a button press becomes given the chain so far,
 * and how the chain is opened, counted down and cleared. They mutate the fighter they are given,
 * which the step function has already copied.
 */

import { CHAIN_LENGTH, CHAIN_WINDOW_TICKS } from './constants';
import type { AttackButton, FighterDef, FighterState } from './types';

/** Returns the move id a button becomes: a finisher on a signature sequence, else the plain move. */
export function resolveChainMove(
  def: FighterDef,
  chain: readonly AttackButton[],
  nextButton: AttackButton,
): string {
  if (chain.length === CHAIN_LENGTH - 1) {
    const sequence = [...chain, nextButton];
    const match = def.combos.find((combo) =>
      combo.sequence.every((button, index) => button === sequence[index]),
    );
    if (match !== undefined) return match.finisherMoveId;
  }
  return nextButton;
}

/** Drops the chain and anything waiting on it. */
export function clearChain(fighter: FighterState): void {
  fighter.chain = [];
  fighter.chainTicksLeft = 0;
  fighter.bufferedButton = null;
}

/** Opens the idle window after a connected hit. */
export function openChainWindow(fighter: FighterState): void {
  fighter.chainTicksLeft = CHAIN_WINDOW_TICKS;
}

/** True while the fighter is helpless from a hit: hitstun or a broken guard. */
function isStunned(fighter: FighterState): boolean {
  return fighter.action === 'hitstun' || fighter.action === 'guardBroken';
}

/** Zeroes each fighter's combo count once the opponent is no longer stunned. */
export function resetStaleCombos(fighters: [FighterState, FighterState]): void {
  const [first, second] = fighters;
  if (!isStunned(second)) first.comboHits = 0;
  if (!isStunned(first)) second.comboHits = 0;
}

/** Counts the idle window down while the fighter is not attacking; clears the chain at zero. */
export function tickChainWindow(fighter: FighterState): void {
  if (fighter.attack !== null || fighter.chain.length === 0) return;
  fighter.chainTicksLeft -= 1;
  if (fighter.chainTicksLeft <= 0) clearChain(fighter);
}

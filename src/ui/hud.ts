/**
 * DOM heads-up display: health bars, round pips, timer, round callouts and the end-of-match panel.
 * The pure functions decide what to show from the match state, and the Hud class only writes the
 * result into the page, touching the DOM when a value actually changes.
 */

import { ROUND_TICKS, ROUNDS_TO_WIN, TICKS_PER_SECOND } from '../core/constants';
import type { MatchState } from '../core/types';

/** The disclaimer copy, verbatim from the spec. */
export const DISCLAIMER =
  'Fictional satire. Names, characters and events do not represent real people, parties, opinions, or facts.';

/** Ticks at the start of a fight during which the FIGHT callout shows. */
const FIGHT_CALLOUT_TICKS = 50;
/** Health share below which a bar turns to its danger colour. */
const LOW_HEALTH_FRACTION = 0.25;
const CONTROLS_HINT = 'A / D move   W jump   J punch   K kick';

/** Whole seconds to show on the round timer, rounded up and never negative. */
export function timerSeconds(ticksLeft: number): number {
  return Math.max(0, Math.ceil(ticksLeft / TICKS_PER_SECOND));
}

/** Health as a share of maximum, clamped to 0..1, and 0 when maximum is not positive. */
export function healthFraction(health: number, maxHealth: number): number {
  if (maxHealth <= 0) return 0;
  return Math.min(1, Math.max(0, health / maxHealth));
}

/** Text of the big centred callout for this state, or null for none. */
export function calloutFor(state: MatchState): string | null {
  if (state.phase === 'intro') return `ROUND ${state.round}`;
  if (state.phase === 'fight') {
    return state.roundTicksLeft > ROUND_TICKS - FIGHT_CALLOUT_TICKS ? 'FIGHT!' : null;
  }
  if (state.phase === 'matchEnd') return null;
  const knockedOut = state.fighters.filter((fighter) => fighter.action === 'ko').length;
  if (knockedOut === state.fighters.length) return 'DOUBLE KO!';
  return knockedOut > 0 ? 'KO!' : 'TIME!';
}

/** Headline of the end-of-match panel. */
export function matchResultText(state: MatchState, names: readonly [string, string]): string {
  return state.winner === null ? "It's a draw!" : `${names[state.winner]} wins!`;
}

/** Creates an element with a class name and optional text. */
function element(tag: string, className: string, text = ''): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** DOM of one fighter's bar, name and pips. */
class FighterBar {
  readonly node: HTMLElement;
  private readonly fill = element('div', 'bar-fill');
  private readonly ghost = element('div', 'bar-ghost');
  private readonly pips: HTMLElement[] = [];
  private lastFraction = -1;
  private lastWins = -1;

  constructor(name: string, side: 'left' | 'right') {
    this.node = element('section', `fighter-bar ${side}`);
    this.node.setAttribute('aria-label', name);
    const track = element('div', 'bar-track');
    track.append(this.ghost, this.fill);
    const row = element('div', 'name-row');
    row.append(element('span', 'name', name));
    const pipRow = element('span', 'pips');
    for (let i = 0; i < ROUNDS_TO_WIN; i++) {
      const pip = element('span', 'pip');
      this.pips.push(pip);
      pipRow.append(pip);
    }
    row.append(pipRow);
    this.node.append(track, row);
  }

  /** Shows the fighter's health share and round wins; CSS transitions do the visual lerp. */
  update(fraction: number, wins: number): void {
    if (fraction !== this.lastFraction) {
      this.lastFraction = fraction;
      this.fill.style.transform = `scaleX(${fraction})`;
      this.ghost.style.transform = `scaleX(${fraction})`;
      this.fill.classList.toggle('low', fraction < LOW_HEALTH_FRACTION);
    }
    if (wins !== this.lastWins) {
      this.lastWins = wins;
      this.pips.forEach((pip, index) => {
        pip.classList.toggle('won', index < wins);
      });
    }
  }
}

/** The whole HUD, built inside a root element. */
export class Hud {
  private readonly names: readonly [string, string];
  private readonly bars: [FighterBar, FighterBar];
  private readonly timer = element('div', 'timer');
  private readonly callout = element('div', 'callout');
  private readonly hint = element('p', 'controls-hint', CONTROLS_HINT);
  private readonly panel = element('section', 'end-panel');
  private readonly result = element('h2', 'result');
  private readonly rematchButton = element('button', 'rematch', 'Rematch');
  private lastSeconds = -1;
  private lastCallout: string | null = null;
  private panelShown = false;

  constructor(root: HTMLElement, names: readonly [string, string], onRematch: () => void) {
    this.names = names;
    this.bars = [new FighterBar(names[0], 'left'), new FighterBar(names[1], 'right')];
    const top = element('header', 'hud-top');
    top.append(this.bars[0].node, this.timer, this.bars[1].node);
    this.callout.setAttribute('aria-live', 'polite');
    this.panel.hidden = true;
    this.rematchButton.setAttribute('type', 'button');
    this.rematchButton.addEventListener('click', onRematch);
    this.panel.append(this.result, this.rematchButton, element('p', 'disclaimer', DISCLAIMER));
    root.append(top, this.callout, this.hint, this.panel);
  }

  /** Writes the current match state into the page. */
  update(state: MatchState): void {
    state.fighters.forEach((fighter, side) => {
      const wins = state.roundWins[side] ?? 0;
      this.bars[side]?.update(healthFraction(fighter.health, fighter.maxHealth), wins);
    });
    const seconds = timerSeconds(state.roundTicksLeft);
    if (seconds !== this.lastSeconds) {
      this.lastSeconds = seconds;
      this.timer.textContent = String(seconds);
    }
    this.updateCallout(calloutFor(state));
    this.hint.hidden = !(state.phase === 'intro' && state.round === 1);
    this.updatePanel(state);
  }

  /** Changes the callout text, replaying its pop-in animation for each new message. */
  private updateCallout(text: string | null): void {
    if (text === this.lastCallout) return;
    this.lastCallout = text;
    this.callout.textContent = text ?? '';
    for (const animation of this.callout.getAnimations()) {
      animation.cancel();
      animation.play();
    }
  }

  /** Shows the end panel when the match ends, and the page footer with it. */
  private updatePanel(state: MatchState): void {
    const shouldShow = state.phase === 'matchEnd';
    if (shouldShow === this.panelShown) return;
    this.panelShown = shouldShow;
    this.panel.hidden = !shouldShow;
    document.body.classList.toggle('match-over', shouldShow);
    if (shouldShow) {
      this.result.textContent = matchResultText(state, this.names);
      this.rematchButton.focus();
    }
  }
}

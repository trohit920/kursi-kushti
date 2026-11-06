/**
 * DOM heads-up display: health and meter bars, round pips, timer, round and event callouts and the
 * end-of-match panel. The pure modules decide what to show from the match state and events, and
 * the Hud class only writes the result into the page, touching the DOM when a value changes.
 */

import { ROUND_TICKS, ROUNDS_TO_WIN } from '../core/constants';
import type { GameEvent, MatchState } from '../core/types';
import { calloutsForEvents, type EventCallout } from './eventCallouts';
import {
  type FighterHudModel,
  type HudModel,
  healthFraction,
  hudModel,
  timerSeconds,
} from './hudModel';
import { REMATCH_ARM_DELAY_MS, rematchArmed } from './rematchGuard';

export { healthFraction, timerSeconds };

/** The disclaimer copy, verbatim from the spec. */
export const DISCLAIMER =
  'Fictional satire. Names, characters and events do not represent real people, parties, opinions, or facts.';

/** Ticks at the start of a fight during which the FIGHT callout shows. */
const FIGHT_CALLOUT_TICKS = 50;
/** Health share below which a bar turns to its danger colour. */
const LOW_HEALTH_FRACTION = 0.25;
const CONTROLS_HINT = 'A / D move   W jump   J punch   K kick   L special   I super   Shift parry';
/** Milliseconds a move-name or reaction callout stays on screen. */
const EVENT_CALLOUT_MS = 1100;
/** Milliseconds a combo count stays up after its last hit. */
const COMBO_CALLOUT_MS = 1300;
/** Most move-name and reaction callouts on screen at once; the oldest is dropped first. */
const MAX_EVENT_CALLOUTS = 4;
const PERCENT_SCALE = 100;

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

/** Builds the Rematch button. */
function buildRematchButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'rematch';
  button.textContent = 'Rematch';
  button.type = 'button';
  return button;
}

/** One thin meter bar with a label; its fill is scaled by CSS. */
class MeterBar {
  readonly node: HTMLElement;
  private readonly fill = element('div', 'meter-fill');
  private lastPct = -1;
  private lastReady = false;

  constructor(kind: 'special' | 'super', label: string) {
    this.node = element('div', `meter ${kind}`);
    this.node.append(element('span', 'meter-label', label));
    const track = element('div', 'meter-track');
    track.append(this.fill);
    this.node.append(track);
  }

  /** Shows the meter share, and the ready state when it is full. */
  update(pct: number, ready: boolean): void {
    if (pct !== this.lastPct) {
      this.lastPct = pct;
      this.fill.style.transform = `scaleX(${pct / PERCENT_SCALE})`;
    }
    if (ready !== this.lastReady) {
      this.lastReady = ready;
      this.node.classList.toggle('ready', ready);
    }
  }
}

/** DOM of one fighter's bar, meters, name, pips and passive status. */
class FighterBar {
  readonly node: HTMLElement;
  private readonly fill = element('div', 'bar-fill');
  private readonly ghost = element('div', 'bar-ghost');
  private readonly special = new MeterBar('special', 'SPECIAL');
  private readonly superMeter = new MeterBar('super', 'SUPER');
  private readonly passive = element('span', 'passive');
  private readonly pips: HTMLElement[] = [];
  private lastPct = -1;
  private lastWins = -1;
  private lastPassive = '';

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
    const meters = element('div', 'meters');
    meters.append(this.special.node, this.superMeter.node);
    this.node.append(track, row, meters, this.passive);
  }

  /** Shows the fighter's health, meters, round wins and passive status. */
  update(model: FighterHudModel): void {
    if (model.healthPct !== this.lastPct) {
      this.lastPct = model.healthPct;
      const fraction = model.healthPct / PERCENT_SCALE;
      this.fill.style.transform = `scaleX(${fraction})`;
      this.ghost.style.transform = `scaleX(${fraction})`;
      this.fill.classList.toggle('low', fraction < LOW_HEALTH_FRACTION);
    }
    this.special.update(model.specialPct, model.specialReady);
    this.superMeter.update(model.superPct, model.superReady);
    if (model.roundWins !== this.lastWins) {
      this.lastWins = model.roundWins;
      this.pips.forEach((pip, index) => {
        pip.classList.toggle('won', index < model.roundWins);
      });
    }
    if (model.passiveText !== this.lastPassive) {
      this.lastPassive = model.passiveText;
      this.passive.textContent = model.passiveText;
    }
  }
}

/** Restarts a CSS animation on an element so a new message pops in again. */
function replayAnimation(node: HTMLElement): void {
  for (const animation of node.getAnimations()) {
    animation.cancel();
    animation.play();
  }
}

/** The whole HUD, built inside a root element. */
export class Hud {
  private readonly names: readonly [string, string];
  private readonly bars: [FighterBar, FighterBar];
  private readonly timer = element('div', 'timer');
  private readonly callout = element('div', 'callout');
  private readonly eventLayer = element('div', 'event-callouts');
  private readonly comboNodes: [HTMLElement, HTMLElement];
  private readonly comboTimers: [number | null, number | null] = [null, null];
  private readonly calloutTimers = new Set<number>();
  private readonly hint = element('p', 'controls-hint', CONTROLS_HINT);
  private readonly panel = element('section', 'end-panel');
  private readonly result = element('h2', 'result');
  private readonly rematchButton = buildRematchButton();
  private lastSeconds = -1;
  private lastCallout: string | null = null;
  private panelShown = false;
  private rematchShownAtMs: number | null = null;
  private rematchTimer: number | null = null;

  constructor(root: HTMLElement, names: readonly [string, string], onRematch: () => void) {
    this.names = names;
    this.bars = [new FighterBar(names[0], 'left'), new FighterBar(names[1], 'right')];
    this.comboNodes = [this.buildComboNode(0), this.buildComboNode(1)];
    const top = element('header', 'hud-top');
    top.append(this.bars[0].node, this.timer, this.bars[1].node);
    this.callout.setAttribute('aria-live', 'polite');
    this.panel.hidden = true;
    this.rematchButton.addEventListener('click', () => {
      if (!rematchArmed(this.rematchShownAtMs, performance.now())) return;
      this.reset();
      onRematch();
    });
    this.panel.append(this.result, this.rematchButton, element('p', 'disclaimer', DISCLAIMER));
    root.append(top, this.callout, this.eventLayer, this.hint, this.panel);
  }

  /** Writes the current match state into the page and returns the model it showed. */
  update(state: MatchState): HudModel {
    const model = hudModel(state);
    this.bars[0].update(model.fighters[0]);
    this.bars[1].update(model.fighters[1]);
    if (model.timerSeconds !== this.lastSeconds) {
      this.lastSeconds = model.timerSeconds;
      this.timer.textContent = String(model.timerSeconds);
    }
    this.updateCallout(calloutFor(state));
    this.hint.hidden = !(state.phase === 'intro' && state.round === 1);
    this.updatePanel(state);
    return model;
  }

  /** Shows move names, reactions and combo counts for one simulation step's events. */
  consume(events: readonly GameEvent[], state: MatchState): void {
    if (events.some((event) => event.type === 'roundStart')) this.reset();
    for (const callout of calloutsForEvents(events, state)) this.showEventCallout(callout);
  }

  /** Clears every event and combo callout and cancels their timers, for a new round or match. */
  reset(): void {
    for (const timer of this.calloutTimers) window.clearTimeout(timer);
    this.calloutTimers.clear();
    for (const side of [0, 1] as const) {
      const pending = this.comboTimers[side];
      if (pending !== null) window.clearTimeout(pending);
      this.comboTimers[side] = null;
      this.comboNodes[side].hidden = true;
    }
    for (const node of this.eventLayer.querySelectorAll('.event-callout:not(.combo)'))
      node.remove();
  }

  /** Builds the reusable combo-count element of one side. */
  private buildComboNode(side: 0 | 1): HTMLElement {
    const node = element('div', `event-callout combo side-${side}`);
    node.hidden = true;
    this.eventLayer.append(node);
    return node;
  }

  /** Shows one callout: combos update in place, other messages pop up and expire. */
  private showEventCallout(callout: EventCallout): void {
    if (callout.kind === 'combo') {
      this.showCombo(callout);
      return;
    }
    const node = element('div', `event-callout ${callout.kind} side-${callout.side}`, callout.text);
    this.eventLayer.append(node);
    const live = this.eventLayer.querySelectorAll('.event-callout:not(.combo)');
    if (live.length > MAX_EVENT_CALLOUTS) live[0]?.remove();
    const timer = window.setTimeout(() => {
      node.remove();
      this.calloutTimers.delete(timer);
    }, EVENT_CALLOUT_MS);
    this.calloutTimers.add(timer);
  }

  /** Updates a side's combo count in place and schedules it to disappear. */
  private showCombo(callout: EventCallout): void {
    const node = this.comboNodes[callout.side];
    node.hidden = false;
    node.textContent = callout.text;
    replayAnimation(node);
    const pending = this.comboTimers[callout.side];
    if (pending !== null) window.clearTimeout(pending);
    this.comboTimers[callout.side] = window.setTimeout(() => {
      node.hidden = true;
      this.comboTimers[callout.side] = null;
    }, COMBO_CALLOUT_MS);
  }

  /** Changes the callout text, replaying its pop-in animation for each new message. */
  private updateCallout(text: string | null): void {
    if (text === this.lastCallout) return;
    this.lastCallout = text;
    this.callout.textContent = text ?? '';
    replayAnimation(this.callout);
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
      this.armRematch();
    } else {
      this.disarmRematch();
    }
  }

  /** Keeps Rematch disabled and unfocused until the arm delay passes, so a Space mash cannot hit it. */
  private armRematch(): void {
    this.rematchShownAtMs = performance.now();
    this.rematchButton.disabled = true;
    this.rematchTimer = window.setTimeout(() => {
      this.rematchButton.disabled = false;
      this.rematchButton.focus();
    }, REMATCH_ARM_DELAY_MS);
  }

  /** Cancels a pending arm timer and resets the button when the panel hides. */
  private disarmRematch(): void {
    if (this.rematchTimer !== null) window.clearTimeout(this.rematchTimer);
    this.rematchTimer = null;
    this.rematchShownAtMs = null;
    this.rematchButton.disabled = false;
  }
}

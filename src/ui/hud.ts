/**
 * DOM heads-up display: health and meter bars, round pips, timer, and round and event callouts.
 * The pure modules decide what to show from the match state and events, and the Hud class only
 * writes the result into the page, touching the DOM when a value changes. Callout expiry runs on the
 * game time it is given, so a paused match holds every callout where it is.
 */

import { MODE_TICK_LIMIT, ROUND_TICKS, ROUNDS_TO_WIN } from '../core/constants';
import { isNoManStanding } from '../core/modes/noMans';
import type { GameEvent, MatchState } from '../core/types';
import { KEY_LAYOUTS } from '../input/keyboard';
import { CalloutClock } from './calloutClock';
import { NO_MAN_STANDING_TITLE } from './copy';
import { calloutsForEvents, type EventCallout } from './eventCallouts';
import {
  blankHudModel,
  type FighterHudModel,
  type HudModel,
  healthFraction,
  hudModel,
  timerSeconds,
} from './hudModel';
import { controlsHint } from './keyNames';
import { type CountModel, countPanelView, modeHudModel } from './modeHud';

export { healthFraction, timerSeconds };

/** Ticks at the start of a fight during which the FIGHT callout shows. */
const FIGHT_CALLOUT_TICKS = 50;
/** Health share below which a bar turns to its danger colour. */
const LOW_HEALTH_FRACTION = 0.25;
/** Milliseconds a move-name or reaction callout stays on screen. */
const EVENT_CALLOUT_MS = 1100;
/** Milliseconds a combo count stays up after its last hit. */
const COMBO_CALLOUT_MS = 1300;
/** Most move-name and reaction callouts on screen at once; the oldest is dropped first. */
const MAX_EVENT_CALLOUTS = 4;
const PERCENT_SCALE = 100;

/** Text of the callout when a Last Man Standing fight ends with someone still on the floor. */
function countOutCallout(state: MatchState, knockedOut: number): string {
  if (knockedOut === state.fighters.length) return 'DOUBLE COUNT OUT!';
  const { rules } = state;
  const downSide = state.fighters[0].action === 'ko' ? 0 : 1;
  const stillCounting = rules.kind === 'lastman' && rules.sides[downSide].countTicks > 0;
  return stillCounting ? 'FIRST UP!' : 'COUNT OUT!';
}

/** Text of the callout when a round has ended. */
function roundEndCallout(state: MatchState): string {
  const knockedOut = state.fighters.filter((fighter) => fighter.action === 'ko').length;
  if (knockedOut === 0) return 'TIME!';
  if (state.rules.kind === 'lastman') return countOutCallout(state, knockedOut);
  if (isNoManStanding(state)) return NO_MAN_STANDING_TITLE.toUpperCase();
  return knockedOut === state.fighters.length ? 'DOUBLE KO!' : 'KO!';
}

/** Text of the big centred callout for this state, or null for none. */
export function calloutFor(state: MatchState, introLabel: string | null = null): string | null {
  if (state.phase === 'intro') return introLabel ?? `ROUND ${state.round}`;
  if (state.phase === 'fight') {
    const startTicks = state.rules.kind === 'classic' ? ROUND_TICKS : MODE_TICK_LIMIT;
    return state.roundTicksLeft > startTicks - FIGHT_CALLOUT_TICKS ? 'FIGHT!' : null;
  }
  return state.phase === 'matchEnd' ? null : roundEndCallout(state);
}

/** Creates an element with a class name and optional text. */
function element(tag: string, className: string, text = ''): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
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
  private readonly modeLine = element('span', 'mode-line');
  private readonly pips: HTMLElement[] = [];
  private lastPct = -1;
  private lastWins = -1;
  private lastPassive = '';
  private lastModeLine = '';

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
    this.node.append(track, row, meters, this.passive, this.modeLine);
  }

  /** Shows the line a match mode has for this fighter. */
  showModeLine(text: string): void {
    if (text === this.lastModeLine) return;
    this.lastModeLine = text;
    this.modeLine.textContent = text;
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

/** The count over one downed fighter: seconds left, and how far the mash has got. */
class CountPanel {
  readonly node: HTMLElement;
  private readonly number = element('div', 'count-number');
  private readonly label = element('div', 'count-label');
  private readonly fill = element('div', 'count-fill');
  private readonly track = element('div', 'count-track');
  private lastNumber = '';
  private lastScale = -1;
  private lastFinal: boolean | null = null;
  private lastHidden = true;

  constructor(side: 0 | 1) {
    this.node = element('div', `count-panel side-${side}`);
    this.track.append(this.fill);
    this.node.append(this.number, this.label, this.track);
    this.node.hidden = true;
  }

  /** Shows a count, or hides the panel when there is none; touches only what changed. */
  update(model: CountModel | null): void {
    const hidden = model === null;
    if (hidden !== this.lastHidden) {
      this.lastHidden = hidden;
      this.node.hidden = hidden;
    }
    if (model === null) return;
    const view = countPanelView(model);
    if (view.number !== this.lastNumber) {
      this.lastNumber = view.number;
      this.number.textContent = view.number;
    }
    if (view.fillScale !== this.lastScale) {
      this.lastScale = view.fillScale;
      this.fill.style.transform = `scaleX(${view.fillScale})`;
    }
    if (view.final !== this.lastFinal) {
      this.lastFinal = view.final;
      this.label.textContent = view.label;
      this.track.hidden = !view.showTrack;
      this.node.classList.toggle('final', view.final);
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
  private readonly bars: [FighterBar, FighterBar];
  private readonly timer = element('div', 'timer');
  private readonly callout = element('div', 'callout');
  private readonly eventLayer = element('div', 'event-callouts');
  private readonly banner = element('div', 'mode-banner');
  private readonly counts: [CountPanel, CountPanel] = [new CountPanel(0), new CountPanel(1)];
  private readonly comboNodes: [HTMLElement, HTMLElement];
  private readonly comboTimers: [number | null, number | null] = [null, null];
  private readonly calloutTimers = new Set<number>();
  private readonly clock = new CalloutClock();
  private readonly model = blankHudModel();
  private readonly hint = element('p', 'controls-hint', controlsHint(KEY_LAYOUTS[0]));
  private lastSeconds = -1;
  private lastCallout: string | null = null;
  private lastBanner: string | null = null;
  private lastTimerHidden: boolean | null = null;
  private lastHintHidden: boolean | null = null;
  private readonly showControlsHint: boolean;
  private readonly introLabel: string | null;
  private readonly nodes: HTMLElement[];

  /**
   * Builds the HUD in the root; showControlsHint is the player 1 key list during round 1's intro. An
   * introLabel marks a single-fall fight: it replaces the round number, and round pips mean nothing.
   * The centre extra, such as the pause button, sits under the timer so the two never overlap.
   */
  constructor(
    root: HTMLElement,
    names: readonly [string, string],
    showControlsHint: boolean,
    introLabel: string | null = null,
    centreExtra: HTMLElement | null = null,
  ) {
    this.showControlsHint = showControlsHint;
    this.introLabel = introLabel;
    this.bars = [new FighterBar(names[0], 'left'), new FighterBar(names[1], 'right')];
    this.comboNodes = [this.buildComboNode(0), this.buildComboNode(1)];
    const top = element('header', 'hud-top');
    top.classList.toggle('single-fall', introLabel !== null);
    const centre = element('div', 'hud-centre');
    centre.append(this.timer, ...(centreExtra === null ? [] : [centreExtra]));
    top.append(this.bars[0].node, centre, this.bars[1].node);
    this.callout.setAttribute('aria-live', 'polite');
    this.hint.hidden = true;
    this.banner.hidden = true;
    this.banner.setAttribute('role', 'status');
    this.nodes = [
      top,
      this.callout,
      this.eventLayer,
      this.hint,
      this.banner,
      this.counts[0].node,
      this.counts[1].node,
    ];
    root.append(...this.nodes);
  }

  /**
   * Writes the current match state into the page and returns the model it showed. elapsedMs is the
   * game time since the last update; it expires callouts, and is zero or absent when none passed.
   */
  update(state: MatchState, elapsedMs = 0): HudModel {
    this.clock.advance(elapsedMs);
    const model = hudModel(state, this.model);
    this.bars[0].update(model.fighters[0]);
    this.bars[1].update(model.fighters[1]);
    if (model.timerSeconds !== this.lastSeconds) {
      this.lastSeconds = model.timerSeconds;
      this.timer.textContent = String(model.timerSeconds);
    }
    this.updateCallout(calloutFor(state, this.introLabel));
    this.updateMode(state);
    const hintHidden = !(this.showControlsHint && state.phase === 'intro' && state.round === 1);
    if (hintHidden !== this.lastHintHidden) {
      this.lastHintHidden = hintHidden;
      this.hint.hidden = hintHidden;
    }
    return model;
  }

  /** Shows what the match's rules add: the count, the status lines and the shrink warning. */
  private updateMode(state: MatchState): void {
    const mode = modeHudModel(state);
    if (mode.showTimer === this.lastTimerHidden) {
      this.lastTimerHidden = !mode.showTimer;
      this.timer.hidden = !mode.showTimer;
    }
    this.bars[0].showModeLine(mode.lines[0]);
    this.bars[1].showModeLine(mode.lines[1]);
    this.counts[0].update(mode.counts[0]);
    this.counts[1].update(mode.counts[1]);
    if (mode.banner !== this.lastBanner) {
      this.lastBanner = mode.banner;
      this.banner.hidden = mode.banner === null;
      this.banner.textContent = mode.banner ?? '';
    }
  }

  /** Shows move names, reactions and combo counts for one simulation step's events. */
  consume(events: readonly GameEvent[], state: MatchState): void {
    if (events.some((event) => event.type === 'roundStart')) this.reset();
    for (const callout of calloutsForEvents(events, state)) this.showEventCallout(callout);
  }

  /** Clears every event and combo callout and cancels their timers, for a new round or match. */
  reset(): void {
    for (const timer of this.calloutTimers) this.clock.cancel(timer);
    this.calloutTimers.clear();
    for (const side of [0, 1] as const) {
      const pending = this.comboTimers[side];
      if (pending !== null) this.clock.cancel(pending);
      this.comboTimers[side] = null;
      this.comboNodes[side].hidden = true;
    }
    for (const node of this.eventLayer.querySelectorAll('.event-callout:not(.combo)'))
      node.remove();
  }

  /** Cancels every timer and removes the HUD from the page. The centre extra is the caller's. */
  dispose(): void {
    this.reset();
    for (const node of this.nodes) node.remove();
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
    const timer = this.clock.schedule(EVENT_CALLOUT_MS, () => {
      node.remove();
      this.calloutTimers.delete(timer);
    });
    this.calloutTimers.add(timer);
  }

  /** Updates a side's combo count in place and schedules it to disappear. */
  private showCombo(callout: EventCallout): void {
    const node = this.comboNodes[callout.side];
    node.hidden = false;
    node.textContent = callout.text;
    replayAnimation(node);
    const pending = this.comboTimers[callout.side];
    if (pending !== null) this.clock.cancel(pending);
    this.comboTimers[callout.side] = this.clock.schedule(COMBO_CALLOUT_MS, () => {
      node.hidden = true;
      this.comboTimers[callout.side] = null;
    });
  }

  /** Changes the callout text, replaying its pop-in animation for each new message. */
  private updateCallout(text: string | null): void {
    if (text === this.lastCallout) return;
    this.lastCallout = text;
    this.callout.textContent = text ?? '';
    replayAnimation(this.callout);
  }
}

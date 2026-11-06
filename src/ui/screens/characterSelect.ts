/**
 * Character select: the roster strip along the bottom, a dossier for each player, and the live
 * fighters between them. All the rules live in selectModel; this file turns its answers into the
 * page and turns keys, clicks and taps back into its calls.
 */

import { MAX_CUSTOM_FIGHTERS } from '../../core/customFighter';
import type { SaveData } from '../../core/progression';
import {
  RANDOM_OPPONENT_LINE,
  RANDOM_OPPONENT_NAME,
  SELECT_HEADING_FIRST,
  SELECT_HEADING_SECOND,
} from '../copy';
import type { Screen } from '../router';
import {
  buyTarget,
  canConfirm,
  confirmSelect,
  createSelect,
  isCreateSlot,
  isSelectComplete,
  moveSelect,
  nextChoosingSide,
  pointSelect,
  type SelectEntry,
  type SelectMode,
  type SelectState,
  type Side,
  selectKeyAction,
  selectModel,
  sideCanAct,
  sideNeedsUnlock,
  slotFighter,
  undoConfirm,
} from '../selectModel';
import { actionButton, backButton, element, keyChip, screenRoot, storageNote } from './dom';
import { approvalStamp } from './mainMenu';

/** What the screen needs from the rest of the app. */
export interface SelectOptions {
  mode: SelectMode;
  /** Heading of the bar, such as "2 Players" or a difficulty's name. */
  matchLabel: string;
  save: SaveData;
  storageAvailable: boolean;
  firstCursor: number;
  /** Shows a fighter in a side's slot of the live stage; null empties it. */
  preview(side: Side, fighterId: string | null): void;
  /** Buys a fighter and returns the save and whether it could be stored. */
  buy(fighterId: string): { save: SaveData; storageAvailable: boolean };
  /** Opens the creator for a new fighter. */
  onCreate(): void;
  /** Opens the creator on a fighter the player made. */
  onEdit(fighterId: string): void;
  onBack(): void;
  onComplete(state: SelectState): void;
}

/** Key chips shown beside a side's pick button. */
const HOTSEAT_KEY_HINTS: readonly [readonly string[], readonly string[]] = [
  ['A', 'D', 'J'],
  ['<', '>', ','],
];
const SOLO_KEY_HINTS: readonly string[] = ['A', 'D', 'J'];
const BUY_KEY_HINT = 'B';
const RANDOM_MARK = '?';
const CREATE_MARK = '+';
const CREATE_NAME = 'Create your own';
const CREATE_TILE_LABEL = 'Create';
const CREATE_FULL_LABEL = 'Full';
const CREATE_FULL_LINE = 'Six fighters made. Delete one to add another.';
const EDIT_KEY_HINT = 'E';
const BUTTON_TARGET_KEYS: ReadonlySet<string> = new Set(['Enter', 'Space', 'NumpadEnter']);
const LOCKED_BUY_HINT = 'beat them on CM or PM';
const LOCKED_RIVAL_HINT = 'Locked. Beat them on CM or PM to unlock.';

/** One player's text column. */
interface Dossier {
  node: HTMLElement;
  owner: HTMLElement;
  name: HTMLElement;
  archetype: HTMLElement;
  passive: HTMLElement;
  moves: HTMLElement;
  action: HTMLElement;
}

/** Builds an empty dossier. */
function buildDossier(side: Side): Dossier {
  const dossier: Dossier = {
    node: element('div', `dossier side-${side}`),
    owner: element('p', 'dossier-owner'),
    name: element('h3', 'dossier-name'),
    archetype: element('p', 'dossier-archetype'),
    passive: element('p', 'dossier-passive'),
    moves: element('div', 'dossier-moves'),
    action: element('div', 'dossier-action'),
  };
  dossier.name.setAttribute('aria-live', 'polite');
  dossier.node.append(
    dossier.owner,
    dossier.name,
    dossier.archetype,
    dossier.passive,
    dossier.moves,
    dossier.action,
  );
  return dossier;
}

/** Builds one line of the moves list. */
function moveLine(kind: string, name: string): HTMLElement {
  const line = element('p', 'dossier-move');
  line.append(element('span', 'dossier-move-kind', kind), name);
  return line;
}

/** The screen's live state and page nodes. */
class CharacterSelect {
  readonly node = screenRoot('select');
  private readonly options: SelectOptions;
  private readonly heading = element('h2', 'screen-heading select-title');
  private readonly roster = element('div', 'roster');
  private readonly dossiers: [Dossier, Dossier] = [buildDossier(0), buildDossier(1)];
  private readonly tiles: HTMLElement[] = [];
  private readonly stampSlot = element('div', 'select-stamp');
  private readonly noteSlot = element('div', 'select-note');
  private readonly randomMark = element('div', 'random-mark', RANDOM_MARK);
  private state: SelectState;
  private save: SaveData;
  private storageAvailable: boolean;
  private shownFighters: [string | null | undefined, string | null | undefined] = [
    undefined,
    undefined,
  ];

  constructor(options: SelectOptions) {
    this.options = options;
    this.save = options.save;
    this.storageAvailable = options.storageAvailable;
    this.state = createSelect(options.mode, options.save, options.firstCursor);
    this.buildRoster();
    const top = element('header', 'select-bar');
    top.append(
      backButton(() => this.goBack()),
      this.heading,
      this.stampSlot,
    );
    this.node.append(
      top,
      this.dossiers[0].node,
      this.dossiers[1].node,
      this.noteSlot,
      this.roster,
      this.randomMark,
    );
  }

  /** Focuses the roster and draws the first state. */
  onShown(): void {
    this.roster.focus();
    this.render();
  }

  /** Acts on a key press; Enter or Space on a focused button is left to the button. */
  onKey(event: KeyboardEvent): void {
    if (event.target instanceof HTMLButtonElement && BUTTON_TARGET_KEYS.has(event.code)) return;
    const action = selectKeyAction(event.code, this.state);
    if (action === null) return;
    event.preventDefault();
    if (action.kind !== 'move' && event.repeat) return;
    if (action.kind === 'move') this.update(moveSelect(this.state, action.side, action.delta));
    if (action.kind === 'confirm') this.confirm(action.side);
    if (action.kind === 'buy') this.buy();
    if (action.kind === 'edit') this.edit();
    if (action.kind === 'back') this.goBack();
  }

  /** Builds the roster strip; a tile acts for the first side still choosing. */
  private buildRoster(): void {
    this.roster.tabIndex = 0;
    this.roster.setAttribute('role', 'listbox');
    this.roster.setAttribute('aria-label', 'Fighters');
    const { entries } = selectModel(this.save, 0);
    entries.forEach((entry, slot) => {
      this.addTile(slot, entry.tileLabel, entry.shirtColor, entry.vestColor);
    });
    const { createSlot, randomSlot } = this.state.layout;
    this.addTile(
      createSlot,
      this.isFull() ? CREATE_FULL_LABEL : CREATE_TILE_LABEL,
      null,
      null,
      CREATE_MARK,
    );
    if (this.options.mode === 'ai') this.addTile(randomSlot, RANDOM_OPPONENT_NAME, null, null);
  }

  /** Adds one tile to the strip. */
  private addTile(
    slot: number,
    name: string,
    shirt: string | null,
    vest: string | null,
    mark = RANDOM_MARK,
  ): void {
    const tile = element('div', 'tile');
    if (slot === this.state.layout.createSlot) tile.classList.add('tile-create');
    tile.id = `tile-${slot}`;
    tile.setAttribute('role', 'option');
    tile.dataset.slot = String(slot);
    const swatch = element('span', 'tile-swatch');
    if (shirt !== null && vest !== null) {
      swatch.style.setProperty('--tile-shirt', shirt);
      swatch.style.setProperty('--tile-vest', vest);
    } else {
      swatch.textContent = mark;
    }
    tile.append(swatch, element('span', 'tile-name', name), element('span', 'tile-cost'));
    tile.addEventListener('click', () => this.onTileClick(slot));
    this.tiles.push(tile);
    this.roster.append(tile);
  }

  /** A first tap highlights a tile for the side choosing; a second tap on it confirms. */
  private onTileClick(slot: number): void {
    const side = nextChoosingSide(this.state);
    if (side === null) return;
    if (slot === this.state.cursors[side]) this.confirm(side);
    else this.update(pointSelect(this.state, side, slot));
  }

  /** Confirms a side's pick, and hands over once both are in. */
  private confirm(side: Side): void {
    if (isCreateSlot(this.state, this.state.cursors[side])) {
      this.create(side);
      return;
    }
    if (!canConfirm(this.state, this.save, side)) return;
    this.update(confirmSelect(this.state, this.save, side));
    if (isSelectComplete(this.state)) this.options.onComplete(this.state);
    else this.roster.focus();
  }

  /** Buys the fighter under a side's cursor; the shared buy key serves the first side able. */
  private buy(side?: Side): void {
    const target = buyTarget(this.state, this.save, side);
    if (target === null) return;
    const bought = this.options.buy(target);
    this.save = bought.save;
    this.storageAvailable = bought.storageAvailable;
    this.roster.focus();
    this.render();
  }

  /** True when the save holds as many custom fighters as it may. */
  private isFull(): boolean {
    return this.save.customFighters.length >= MAX_CUSTOM_FIGHTERS;
  }

  /** Opens the creator for a new fighter, unless the save is full. */
  private create(side: Side): void {
    if (!sideCanAct(this.state, side) || this.isFull()) return;
    this.options.onCreate();
  }

  /** Opens the creator on the custom fighter under a side's cursor; the shared key serves the first side able. */
  private edit(side?: Side): void {
    const sides: readonly Side[] = side === undefined ? [0, 1] : [side];
    for (const candidate of sides) {
      if (!sideCanAct(this.state, candidate)) continue;
      const entry = this.entryAt(this.state.cursors[candidate]);
      if (entry?.isCustom !== true) continue;
      this.options.onEdit(entry.id);
      return;
    }
  }

  /** The fighter in a slot, or null for the create tile and the random slot. */
  private entryAt(slot: number): SelectEntry | null {
    return slotFighter(this.state.layout, slot) === null
      ? null
      : selectModel(this.save, slot).highlighted;
  }

  /** Takes back the latest pick, or leaves the screen when there is none. */
  private goBack(): void {
    const undone = undoConfirm(this.state);
    if (undone === null) this.options.onBack();
    else this.update(undone);
  }

  /** Moves to a new state and redraws. */
  private update(state: SelectState): void {
    this.state = state;
    this.render();
  }

  /** Redraws everything from the current state. */
  private render(): void {
    this.heading.textContent = this.headingText();
    this.stampSlot.replaceChildren(approvalStamp(this.save.approval));
    const note = storageNote(this.storageAvailable);
    this.noteSlot.replaceChildren(...(note === null ? [] : [note]));
    this.renderTiles();
    for (const side of [0, 1] as const) this.renderSide(side);
    const rivalSlot = this.state.cursors[1];
    this.randomMark.hidden = rivalSlot !== this.state.layout.randomSlot;
  }

  /** The heading: whose choice it is, and against what. */
  private headingText(): string {
    if (this.options.mode === 'hotseat') return this.options.matchLabel;
    const stage = this.state.confirmed[0] ? SELECT_HEADING_SECOND : SELECT_HEADING_FIRST;
    return `${stage}: ${this.options.matchLabel}`;
  }

  /** Marks cursors and locks on the strip. */
  private renderTiles(): void {
    const { entries } = selectModel(this.save, 0);
    const [first, second] = this.state.cursors;
    const hideSecond = this.options.mode === 'ai' && !this.state.confirmed[0];
    for (const [slot, tile] of this.tiles.entries()) {
      const entry = entries[slot];
      const isFirst = slot === first;
      const isSecond = slot === second && !hideSecond;
      tile.classList.toggle('cursor-first', isFirst);
      tile.classList.toggle('cursor-second', isSecond);
      tile.classList.toggle('picked-first', isFirst && this.state.confirmed[0]);
      tile.classList.toggle('picked-second', isSecond && this.state.confirmed[1]);
      tile.classList.toggle('locked', entry?.locked === true);
      tile.setAttribute('aria-selected', String(isFirst));
      const cost = tile.querySelector('.tile-cost');
      if (cost !== null) cost.textContent = entry?.locked === true ? String(entry.cost) : '';
    }
    const active = nextChoosingSide(this.state) ?? 0;
    this.roster.setAttribute('aria-activedescendant', `tile-${this.state.cursors[active]}`);
  }

  /** Redraws one side's dossier and preview. */
  private renderSide(side: Side): void {
    const dossier = this.dossiers[side];
    const slot = this.state.cursors[side];
    const fighterId = slotFighter(this.state.layout, slot);
    dossier.node.classList.toggle(
      'waiting',
      !sideCanAct(this.state, side) && !this.state.confirmed[side],
    );
    dossier.owner.textContent = this.ownerText(side);
    const entry = this.entryAt(slot);
    if (entry !== null) this.renderEntry(dossier, entry);
    else if (isCreateSlot(this.state, slot)) this.renderCreate(dossier);
    else this.renderRandom(dossier);
    this.renderAction(dossier, side);
    if (this.shownFighters[side] !== fighterId) {
      this.shownFighters[side] = fighterId;
      this.options.preview(side, fighterId);
    }
  }

  /** Who a side is. */
  private ownerText(side: Side): string {
    if (this.options.mode === 'hotseat') return side === 0 ? 'Player 1' : 'Player 2';
    return side === 0 ? 'You' : 'Rival';
  }

  /** Fills a dossier for the create tile. */
  private renderCreate(dossier: Dossier): void {
    dossier.name.textContent = CREATE_NAME;
    dossier.archetype.textContent = '';
    dossier.passive.textContent = this.isFull() ? CREATE_FULL_LINE : '';
    dossier.moves.replaceChildren();
  }

  /** Fills a dossier with the random opponent. */
  private renderRandom(dossier: Dossier): void {
    dossier.name.textContent = RANDOM_OPPONENT_NAME;
    dossier.archetype.textContent = '';
    dossier.passive.textContent = RANDOM_OPPONENT_LINE;
    dossier.moves.replaceChildren();
  }

  /** Fills a dossier with a fighter's data. */
  private renderEntry(dossier: Dossier, entry: SelectEntry): void {
    dossier.name.textContent = entry.name;
    dossier.archetype.textContent = entry.archetype;
    const passiveName = element('strong', 'dossier-passive-name', `${entry.passiveName}. `);
    dossier.passive.replaceChildren(passiveName, entry.passiveLine);
    dossier.moves.replaceChildren(
      moveLine('Special', entry.specialName),
      moveLine('Super', entry.superName),
    );
  }

  /** Fills a side's action row: pick, buy, how to earn, or the stamp once picked. */
  private renderAction(dossier: Dossier, side: Side): void {
    if (this.state.confirmed[side]) {
      dossier.action.replaceChildren(element('p', 'dossier-stamp', 'Nominated'));
      return;
    }
    if (!sideCanAct(this.state, side)) {
      dossier.action.replaceChildren();
      return;
    }
    const slot = this.state.cursors[side];
    if (isCreateSlot(this.state, slot)) {
      this.renderCreateAction(dossier, side);
      return;
    }
    const entry = this.entryAt(slot);
    if (entry?.locked === true) this.renderLockedAction(dossier, side, entry);
    else this.renderPickAction(dossier, side, entry?.isCustom === true);
  }

  /** Shows the pick button with the keys that also press it. */
  private renderPickAction(dossier: Dossier, side: Side, isCustom: boolean): void {
    const label = sideNeedsUnlock(this.state, side) ? 'Nominate' : 'Challenge';
    const button = actionButton('pick-button', label, () => this.confirm(side));
    const nodes: HTMLElement[] = [button, this.keyHints(side)];
    if (isCustom) {
      const edit = actionButton('pick-button edit', 'Edit', () => this.edit(side));
      edit.append(keyChip(EDIT_KEY_HINT));
      nodes.push(edit);
    }
    dossier.action.replaceChildren(...nodes);
  }

  /** Shows the create button, or nothing when the save already holds the most fighters. */
  private renderCreateAction(dossier: Dossier, side: Side): void {
    if (this.isFull()) {
      dossier.action.replaceChildren();
      return;
    }
    const button = actionButton('pick-button', 'Create', () => this.confirm(side));
    dossier.action.replaceChildren(button, this.keyHints(side));
  }

  /** Shows what a locked fighter needs: buy now, how to earn, or nothing for an AI rival. */
  private renderLockedAction(dossier: Dossier, side: Side, entry: SelectEntry): void {
    if (!sideNeedsUnlock(this.state, side)) {
      const challenge = actionButton('pick-button', 'Challenge', () => this.confirm(side));
      dossier.action.replaceChildren(
        element('p', 'dossier-locked', LOCKED_RIVAL_HINT),
        challenge,
        this.keyHints(side),
      );
      return;
    }
    if (entry.affordable) {
      const buy = actionButton('pick-button buy', `Buy ${entry.cost}`, () => this.buy(side));
      buy.append(keyChip(BUY_KEY_HINT));
      dossier.action.replaceChildren(buy);
      return;
    }
    dossier.action.replaceChildren(
      element('p', 'dossier-locked', `Locked. Earn ${entry.cost} Approval, or ${LOCKED_BUY_HINT}.`),
    );
  }

  /** The key chips of a side. */
  private keyHints(side: Side): HTMLElement {
    const hints = element('span', 'key-hints');
    const keys = this.options.mode === 'hotseat' ? HOTSEAT_KEY_HINTS[side] : SOLO_KEY_HINTS;
    hints.append(...keys.map((key) => keyChip(key)));
    return hints;
  }
}

/** Builds the character select screen. */
export function characterSelectScreen(options: SelectOptions): Screen {
  const screen = new CharacterSelect(options);
  return {
    name: 'select',
    node: screen.node,
    onShown: () => screen.onShown(),
    onKey: (event) => screen.onKey(event),
  };
}

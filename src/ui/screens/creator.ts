/**
 * The fighter creator: one fighter at a time, built from fixed option rows beside a live 3D preview.
 * creatorModel holds the rules; this file draws the rows, keeps one active row with a visible focus
 * ring, and turns keys, clicks and taps into the model's calls. Names are only ever set as text.
 */

import type { CustomFighterSpec } from '../../core/customFighter';
import type { FighterDef } from '../../core/types';
import {
  CREATOR_ROWS,
  creatorKeyAction,
  type Draft,
  draftChanged,
  draftFrom,
  draftProblem,
  draftToSpec,
  moveRow,
  NAME_MAX_LENGTH,
  optionOf,
  previewDef,
  type RowDef,
  type RowKey,
  setOption,
  stepOption,
} from '../creatorModel';
import type { Screen } from '../router';
import { actionButton, backButton, element, screenRoot } from './dom';

/** What the screen needs from the rest of the app. */
export interface CreatorOptions {
  /** The fighter being edited, or null for a new one. */
  editing: CustomFighterSpec | null;
  /** Makes the id of a new fighter. */
  newId(): string;
  /** Shows a fighter in the live preview. */
  preview(def: FighterDef): void;
  onSave(spec: CustomFighterSpec): void;
  onDelete(id: string): void;
  onBack(): void;
}

const NEW_HEADING = 'New fighter';
const EDIT_HEADING = 'Edit fighter';
const DELETE_LABEL = 'Delete';
const DELETE_CONFIRM_LABEL = 'Delete for good?';
const SAVE_LABEL = 'Save';
const DISCARD_NOTE = 'Unsaved changes. Press Back or Esc again to discard them, or Save.';
const NAME_LABEL = 'Name';
const STEP_BACK_MARK = '<';
const STEP_FORWARD_MARK = '>';
const ACTIVATION_CODES: ReadonlySet<string> = new Set(['Enter', 'Space', 'NumpadEnter']);

/** A drawn row and how to bring it up to date with the draft. */
interface RowView {
  def: RowDef;
  node: HTMLElement;
  refresh(draft: Draft): void;
}

/** The screen's live state and page nodes. */
class Creator {
  readonly node = screenRoot('creator');
  private readonly options: CreatorOptions;
  private readonly rows: RowView[];
  private readonly problem = element('p', 'creator-problem');
  private readonly deleteButton: HTMLButtonElement | null;
  private draft: Draft;
  private active = 0;
  private confirmingDelete = false;
  private askedAboutDiscard = false;
  private readonly initial: Draft;
  private nameInput: HTMLInputElement | null = null;

  constructor(options: CreatorOptions) {
    this.options = options;
    this.draft = draftFrom(options.editing);
    this.initial = this.draft;
    this.problem.setAttribute('role', 'status');
    this.rows = CREATOR_ROWS.map((def, index) => this.buildRow(def, index));
    const grid = element('div', 'creator-rows');
    grid.append(...this.rows.map((row) => row.node));
    const save = actionButton('pick-button creator-save', SAVE_LABEL, () => this.save());
    this.deleteButton =
      options.editing === null
        ? null
        : actionButton('creator-delete', DELETE_LABEL, () => this.requestDelete());
    const actions = element('div', 'creator-actions');
    actions.append(save, ...(this.deleteButton === null ? [] : [this.deleteButton]), this.problem);
    const bar = element('header', 'creator-bar');
    bar.append(
      backButton(() => this.requestBack()),
      element(
        'h2',
        'screen-heading creator-title',
        options.editing === null ? NEW_HEADING : EDIT_HEADING,
      ),
    );
    const panel = element('div', 'creator-panel');
    panel.append(grid);
    bar.append(actions);
    this.node.append(bar, panel);
  }

  /** Draws every row, focuses the first and shows the preview. */
  onShown(): void {
    this.refreshAll();
    this.focusRow(this.active);
  }

  /** Acts on a key press; Enter or Space on a focused action button is left to the button. */
  onKey(event: KeyboardEvent): void {
    const onButton = event.target instanceof HTMLButtonElement;
    if (onButton && ACTIVATION_CODES.has(event.code)) return;
    const action = creatorKeyAction(event.code, event.target instanceof HTMLInputElement);
    if (action === null) return;
    event.preventDefault();
    if (action.kind === 'back') this.requestBack();
    else if (action.kind === 'save') this.save();
    else if (action.kind === 'row') this.focusRow(moveRow(this.active, action.delta));
    else this.step(action.delta);
  }

  /** Builds one row of the grid. */
  private buildRow(def: RowDef, index: number): RowView {
    const node = element('div', `creator-row row-${def.key}`);
    node.tabIndex = -1;
    node.dataset.row = def.key;
    const label = element('span', 'creator-label');
    const current = element('span', 'creator-current');
    label.append(element('span', 'creator-label-text', def.label), current);
    node.addEventListener('pointerdown', () => this.activate(index));
    const view = this.buildControl(def, index, node, current);
    node.prepend(label);
    return { def, node, refresh: view };
  }

  /** Builds the control of a row and returns the function that refreshes it. */
  private buildControl(
    def: RowDef,
    index: number,
    node: HTMLElement,
    current: HTMLElement,
  ): (draft: Draft) => void {
    if (def.kind === 'text') return this.buildTextControl(node);
    if (def.kind === 'stepper') return this.buildStepper(def, index, node);
    const group = element('div', def.kind === 'swatches' ? 'creator-swatches' : 'creator-chips');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', def.label);
    const key = def.key as Exclude<RowKey, 'name'>;
    const buttons = def.options.map((option) => {
      const button = actionButton(
        def.kind === 'swatches' ? 'swatch' : 'chip',
        def.kind === 'swatches' ? '' : option.label,
        () => this.choose(index, key, option.id),
      );
      button.tabIndex = -1;
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-label', option.label);
      button.title = option.label;
      if (option.swatch !== undefined) button.style.setProperty('--swatch', option.swatch);
      return button;
    });
    group.append(...buttons);
    node.append(group);
    return (draft) => {
      const chosen = optionOf(draft, key);
      buttons.forEach((button, position) => {
        const isChosen = def.options[position]?.id === chosen;
        button.classList.toggle('selected', isChosen);
        button.setAttribute('aria-checked', String(isChosen));
      });
      current.textContent =
        def.kind === 'swatches' ? (def.options.find((o) => o.id === chosen)?.label ?? '') : '';
    };
  }

  /** Builds the name field. The name is read as typed and only ever set back as text. */
  private buildTextControl(node: HTMLElement): (draft: Draft) => void {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'creator-input';
    input.maxLength = NAME_MAX_LENGTH;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', NAME_LABEL);
    input.addEventListener('input', () => {
      this.draft = { ...this.draft, name: input.value };
      this.problem.textContent = '';
    });
    this.nameInput = input;
    node.append(input);
    return (draft) => {
      if (input.value !== draft.name) input.value = draft.name;
    };
  }

  /** Builds a row that steps through a long list with two arrow buttons. */
  private buildStepper(def: RowDef, index: number, node: HTMLElement): (draft: Draft) => void {
    const key = def.key as Exclude<RowKey, 'name'>;
    const back = actionButton('step-button', STEP_BACK_MARK, () => this.stepRow(index, key, -1));
    const forward = actionButton('step-button', STEP_FORWARD_MARK, () =>
      this.stepRow(index, key, 1),
    );
    for (const button of [back, forward]) button.tabIndex = -1;
    back.setAttribute('aria-label', `Previous ${def.label}`);
    forward.setAttribute('aria-label', `Next ${def.label}`);
    const value = element('span', 'step-value');
    const main = element('span', 'step-main');
    const detail = element('span', 'step-detail');
    value.append(main, detail);
    const control = element('div', 'creator-stepper');
    control.append(back, value, forward);
    node.append(control);
    return (draft) => {
      const option = def.options.find((candidate) => candidate.id === optionOf(draft, key));
      main.textContent = option?.label ?? '';
      detail.textContent = option?.detail ?? '';
    };
  }

  /** Makes a row the active one and gives it the focus. */
  private activate(index: number): void {
    this.active = index;
    this.confirmingDelete = false;
    this.renderDelete();
    for (const [position, row] of this.rows.entries()) {
      row.node.classList.toggle('active', position === index);
    }
  }

  /** Moves the focus to a row: the name field for the text row, the row itself otherwise. */
  private focusRow(index: number): void {
    this.activate(index);
    const row = this.rows[index];
    if (row === undefined) return;
    if (row.def.kind === 'text') this.nameInput?.focus();
    else row.node.focus();
  }

  /** A tap or click on an option. */
  private choose(index: number, key: Exclude<RowKey, 'name'>, id: string): void {
    this.draft = setOption(this.draft, key, id);
    this.focusRow(index);
    this.refreshAll();
  }

  /** A tap on a stepper arrow. */
  private stepRow(index: number, key: Exclude<RowKey, 'name'>, delta: number): void {
    this.draft = stepOption(this.draft, key, delta);
    this.focusRow(index);
    this.refreshAll();
  }

  /** Steps the active row by a key press. */
  private step(delta: number): void {
    const row = this.rows[this.active];
    if (row === undefined || row.def.key === 'name') return;
    this.draft = stepOption(this.draft, row.def.key, delta);
    this.refreshAll();
  }

  /** Leaves at once if nothing changed; otherwise the first press warns and the second discards. */
  private requestBack(): void {
    if (!draftChanged(this.initial, this.draft) || this.askedAboutDiscard) {
      this.options.onBack();
      return;
    }
    this.askedAboutDiscard = true;
    this.problem.textContent = DISCARD_NOTE;
  }

  /** Brings every row and the preview up to date. */
  private refreshAll(): void {
    if (this.askedAboutDiscard) {
      this.askedAboutDiscard = false;
      this.problem.textContent = '';
    }
    for (const row of this.rows) row.refresh(this.draft);
    this.options.preview(previewDef(this.draft));
  }

  /** Saves the fighter, or points at the name when it is missing. */
  private save(): void {
    const problem = draftProblem(this.draft);
    if (problem !== null) {
      this.problem.textContent = problem;
      this.focusRow(0);
      return;
    }
    const spec = draftToSpec(this.draft, this.options.editing?.id ?? this.options.newId());
    if (spec !== null) this.options.onSave(spec);
  }

  /** The first press asks again; the second deletes. */
  private requestDelete(): void {
    const editing = this.options.editing;
    if (editing === null) return;
    if (this.confirmingDelete) {
      this.options.onDelete(editing.id);
      return;
    }
    this.confirmingDelete = true;
    this.renderDelete();
  }

  /** Shows the delete button in its asking or resting state. */
  private renderDelete(): void {
    if (this.deleteButton === null) return;
    this.deleteButton.textContent = this.confirmingDelete ? DELETE_CONFIRM_LABEL : DELETE_LABEL;
    this.deleteButton.classList.toggle('asking', this.confirmingDelete);
  }
}

/** Builds the creator screen. */
export function creatorScreen(options: CreatorOptions): Screen {
  const screen = new Creator(options);
  return {
    name: 'creator',
    node: screen.node,
    onShown: () => screen.onShown(),
    onKey: (event) => screen.onKey(event),
  };
}

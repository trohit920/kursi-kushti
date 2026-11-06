/**
 * The Options screen: master, music and effects volume sliders that apply as they move, and a
 * reference of the controls drawn from the real key layouts. Sliders answer to the mouse, a touch
 * drag and the keyboard, and the focused control always shows a clear outline.
 */

import { MAX_VOLUME } from '../../audio/sfxMap';
import type { Options } from '../../core/progression';
import { OPTIONS_CONTROLS_HEADING, OPTIONS_HEADING, OPTIONS_VOLUME_HEADING } from '../copy';
import {
  clampVolume,
  controlsSections,
  MIN_VOLUME,
  stepVolume,
  VOLUME_CHANNELS,
  type VolumeChannel,
  withVolume,
} from '../optionsModel';
import type { Screen } from '../router';
import { backButton, element, screenRoot } from './dom';

const PREVIOUS_CONTROL_KEYS: ReadonlySet<string> = new Set(['ArrowUp', 'KeyW']);
const NEXT_CONTROL_KEYS: ReadonlySet<string> = new Set(['ArrowDown', 'KeyS']);
const LOWER_KEYS: ReadonlySet<string> = new Set(['ArrowLeft', 'KeyA']);
const RAISE_KEYS: ReadonlySet<string> = new Set(['ArrowRight', 'KeyD']);
const ACTIVATE_KEY = 'KeyJ';
const SLIDER_ID_PREFIX = 'option-';

/** What the Options screen needs from the app. */
export interface OptionsScreenConfig {
  options: Options;
  /** True on a touch device, which also lists the on-screen keys. */
  touch: boolean;
  /** True when shown over a paused match, which keeps the match visible behind it. */
  overMatch: boolean;
  /** Called with the new options on every move of a slider; the app applies and stores them. */
  onChange(options: Options): void;
  /** Called when a slider is let go, so the app can play a sample at the new level. */
  onPreview(channel: VolumeChannel): void;
  onBack(): void;
}

/** One slider with its label and live value. */
interface SliderRow {
  node: HTMLElement;
  input: HTMLInputElement;
}

/** Builds one volume slider row. */
function buildSlider(
  channel: VolumeChannel,
  label: string,
  config: OptionsScreenConfig,
  current: () => Options,
  setCurrent: (next: Options) => void,
): SliderRow {
  const row = element('div', 'option-row');
  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'option-slider';
  input.id = `${SLIDER_ID_PREFIX}${channel}`;
  input.min = String(MIN_VOLUME);
  input.max = String(MAX_VOLUME);
  input.step = '1';
  input.value = String(current()[channel]);
  const caption = document.createElement('label');
  caption.className = 'option-label';
  caption.htmlFor = input.id;
  caption.textContent = label;
  const readout = document.createElement('output');
  readout.className = 'option-value';
  readout.htmlFor = input.id;
  const show = (): void => {
    const value = clampVolume(Number(input.value));
    readout.textContent = String(value);
    input.setAttribute('aria-valuetext', `${value} percent`);
  };
  input.addEventListener('input', () => {
    show();
    const next = withVolume(current(), channel, Number(input.value));
    setCurrent(next);
    config.onChange(next);
  });
  input.addEventListener('change', () => config.onPreview(channel));
  show();
  row.append(caption, input, readout);
  return { node: row, input };
}

/** Builds the controls reference from the real layouts. */
function buildControls(touch: boolean): HTMLElement {
  const block = element('div', 'options-controls');
  block.append(element('h3', 'options-subheading', OPTIONS_CONTROLS_HEADING));
  for (const section of controlsSections(touch)) {
    const list = element('dl', 'options-controls-list');
    for (const row of section.rows) {
      const line = element('div', 'controls-row');
      line.append(element('dt', '', row.action), element('dd', '', row.keys));
      list.append(line);
    }
    const part = element('section', 'options-section');
    part.append(element('h4', 'options-section-title', section.title), list);
    block.append(part);
  }
  return block;
}

/** Moves focus among the controls, wrapping at both ends. */
function moveControl(controls: readonly HTMLElement[], delta: number): void {
  const index = controls.findIndex((control) => control === document.activeElement);
  const next = index < 0 ? 0 : (index + delta + controls.length) % controls.length;
  controls[next]?.focus();
}

/** Steps the focused slider by whole slider steps and tells the page it changed. */
function stepSlider(input: HTMLInputElement, steps: number): void {
  input.value = String(stepVolume(Number(input.value), steps));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Builds the Options screen. */
export function optionsScreen(config: OptionsScreenConfig): Screen {
  const node = screenRoot('options');
  if (config.overMatch) node.classList.add('over-match');
  let current = config.options;
  const sliders = VOLUME_CHANNELS.map(({ channel, label }) =>
    buildSlider(
      channel,
      label,
      config,
      () => current,
      (next) => {
        current = next;
      },
    ),
  );
  const back = backButton(config.onBack);
  const controls: HTMLElement[] = [...sliders.map((slider) => slider.input), back];
  const volume = element('div', 'options-volume');
  volume.append(
    element('h3', 'options-subheading', OPTIONS_VOLUME_HEADING),
    ...sliders.map((slider) => slider.node),
  );
  const panel = element('div', 'options-panel');
  panel.append(volume, buildControls(config.touch));
  node.append(back, element('h2', 'screen-heading', OPTIONS_HEADING), panel);
  return {
    name: 'options',
    node,
    onShown: () => sliders[0]?.input.focus(),
    onKey: (event) => handleKey(event, controls, config.onBack),
  };
}

/** Acts on a key press: Esc leaves, up and down change control, left and right move a slider. */
function handleKey(
  event: KeyboardEvent,
  controls: readonly HTMLElement[],
  onBack: () => void,
): void {
  const target = event.target;
  if (event.code === 'Escape') {
    onBack();
  } else if (PREVIOUS_CONTROL_KEYS.has(event.code)) {
    event.preventDefault();
    moveControl(controls, -1);
  } else if (NEXT_CONTROL_KEYS.has(event.code)) {
    event.preventDefault();
    moveControl(controls, 1);
  } else if (target instanceof HTMLInputElement) {
    const steps = LOWER_KEYS.has(event.code) ? -1 : RAISE_KEYS.has(event.code) ? 1 : 0;
    if (steps === 0) return;
    event.preventDefault();
    stepSlider(target, steps);
  } else if (event.code === ACTIVATE_KEY && target instanceof HTMLButtonElement) {
    target.click();
  }
}

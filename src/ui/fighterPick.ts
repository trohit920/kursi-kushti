/**
 * Minimal pre-match overlay: two fighter cards, each a button showing the name, archetype and a
 * one-line passive. It works with mouse, touch and keyboard (Tab or arrow keys, then Enter or
 * Space), and a later task replaces it with the full select screen. The pure helpers are tested.
 */

import { getFighterDef } from '../core/data/fighters';
import type { PassiveId } from '../core/types';
import { DISCLAIMER } from './hud';

/** Fighters offered in this phase, in card order. */
export const PICKABLE_FIGHTER_IDS: readonly [string, string] = ['bhashan', 'dashboard'];

/** Display name and one-line effect of a passive. */
const PASSIVE_COPY: Readonly<Partial<Record<PassiveId, { name: string; line: string }>>> = {
  onARoll: { name: 'On a Roll', line: 'Unanswered hits stack bonus damage.' },
  firewallPatch: {
    name: 'Firewall Patch',
    line: 'A shield soaks up damage, then recharges on a cooldown.',
  },
};

/** What a card shows. */
export interface FighterChoice {
  id: string;
  name: string;
  archetype: string;
  passiveName: string;
  passiveLine: string;
  /** Shirt colour as a CSS hex string, for the card swatch. */
  swatch: string;
}

const HEX_RADIX = 16;
const HEX_DIGITS = 6;
const LEFT_KEY = 'ArrowLeft';
const RIGHT_KEY = 'ArrowRight';

/** Builds the card data of one fighter. */
export function fighterChoice(id: string): FighterChoice {
  const def = getFighterDef(id);
  const copy = PASSIVE_COPY[def.passive];
  const shirt = def.visual.palette.shirt.toString(HEX_RADIX).padStart(HEX_DIGITS, '0');
  return {
    id,
    name: def.name,
    archetype: def.archetype,
    passiveName: copy?.name ?? '',
    passiveLine: copy?.line ?? '',
    swatch: `#${shirt}`,
  };
}

/** The fighter the AI takes: the other one of the pair. */
export function opponentFor(id: string): string {
  return id === PICKABLE_FIGHTER_IDS[0] ? PICKABLE_FIGHTER_IDS[1] : PICKABLE_FIGHTER_IDS[0];
}

/** Creates an element with a class name and optional text. */
function node(tag: string, className: string, text = ''): HTMLElement {
  const created = document.createElement(tag);
  created.className = className;
  created.textContent = text;
  return created;
}

/** Builds one fighter card button. */
function buildCard(choice: FighterChoice): HTMLButtonElement {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'pick-card';
  card.dataset.fighter = choice.id;
  const swatch = node('span', 'pick-swatch');
  swatch.style.background = choice.swatch;
  const passive = node('span', 'pick-passive');
  passive.append(node('strong', '', `${choice.passiveName}: `), choice.passiveLine);
  card.append(
    swatch,
    node('span', 'pick-name', choice.name),
    node('span', 'pick-archetype', choice.archetype),
    passive,
  );
  return card;
}

/** Shows the pick overlay; picking removes it and calls onPick with the chosen fighter id. */
export function showFighterPick(parent: HTMLElement, onPick: (fighterId: string) => void): void {
  const overlay = node('section', 'pick-overlay');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'pick-title');
  const title = node('h2', 'pick-title', 'Choose your fighter');
  title.id = 'pick-title';
  const cards = PICKABLE_FIGHTER_IDS.map((id) => buildCard(fighterChoice(id)));
  const row = node('div', 'pick-cards');
  row.append(...cards);
  for (const [index, card] of cards.entries()) {
    card.addEventListener('click', () => {
      overlay.remove();
      onPick(PICKABLE_FIGHTER_IDS[index] ?? PICKABLE_FIGHTER_IDS[0]);
    });
    card.addEventListener('keydown', (event) => {
      if (event.key !== LEFT_KEY && event.key !== RIGHT_KEY) return;
      event.preventDefault();
      cards[(index + 1) % cards.length]?.focus();
    });
  }
  overlay.append(title, row, node('p', 'disclaimer', DISCLAIMER));
  parent.append(overlay);
  cards[0]?.focus();
}

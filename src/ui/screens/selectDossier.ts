/**
 * One player's text column on the character select: who they are, the fighter's name, passive and
 * moves. It only builds and fills the nodes; which fighter to show is decided by the select screen.
 */

import type { SelectEntry, Side } from '../selectModel';
import { element } from './dom';

/** One player's text column. */
export interface Dossier {
  node: HTMLElement;
  owner: HTMLElement;
  name: HTMLElement;
  archetype: HTMLElement;
  passive: HTMLElement;
  moves: HTMLElement;
  action: HTMLElement;
}

/** Builds an empty dossier. */
export function buildDossier(side: Side): Dossier {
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

/** Fills a dossier with a name and one line, for anything that is not a fighter. */
export function fillPlainDossier(dossier: Dossier, name: string, line: string): void {
  dossier.name.textContent = name;
  dossier.archetype.textContent = '';
  dossier.passive.textContent = line;
  dossier.moves.replaceChildren();
}

/** Fills a dossier with a fighter's data. */
export function fillFighterDossier(dossier: Dossier, entry: SelectEntry): void {
  dossier.name.textContent = entry.name;
  dossier.archetype.textContent = entry.archetype;
  const passiveName = element('strong', 'dossier-passive-name', `${entry.passiveName}. `);
  dossier.passive.replaceChildren(passiveName, entry.passiveLine);
  dossier.moves.replaceChildren(
    moveLine('Special', entry.specialName),
    moveLine('Super', entry.superName),
  );
}

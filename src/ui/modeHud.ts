/**
 * Pure view-model of what each match mode adds to the HUD: the count and its mash bar, falls taken,
 * the shrink warning, who is outside the line and what is in hand. Classic adds nothing, and keeps
 * its timer. It touches no DOM, so everything the HUD decides here can be tested.
 */

import { PERCENT_SCALE, TICKS_PER_SECOND } from '../core/constants';
import { LASTMAN_FALLS_TO_LOSE, risePressesNeeded } from '../core/modes/lastMan';
import type { HeldItem, LastManRules, LastManSide, NoMansRules } from '../core/modes/modeTypes';
import { isOutside } from '../core/modes/noMans';
import type { MatchState } from '../core/types';
import {
  COUNT_FINAL_LABEL,
  COUNT_MASH_LABEL,
  fallsLine,
  ITEM_LABELS,
  OUTSIDE_LINE,
  shrinkBanner,
} from './copy';

/** The count over one downed fighter. */
export interface CountModel {
  /** Whole seconds left, rounded up. */
  seconds: number;
  /** Share of the rise's presses made, 0..100; 0 on a count that cannot be beaten. */
  mashPct: number;
  /** True on the fall that always loses. */
  final: boolean;
}

/** The fields of the panel that shows a count. */
export interface CountPanelView {
  number: string;
  label: string;
  /** Scale of the mash bar's fill, 0..1. */
  fillScale: number;
  showTrack: boolean;
  final: boolean;
}

/** Works out what the count panel writes for a count. */
export function countPanelView(model: CountModel): CountPanelView {
  return {
    number: String(model.seconds),
    label: model.final ? COUNT_FINAL_LABEL : COUNT_MASH_LABEL,
    fillScale: model.mashPct / PERCENT_SCALE,
    showTrack: !model.final,
    final: model.final,
  };
}

/** What a mode adds to the HUD. */
export interface ModeHudModel {
  showTimer: boolean;
  counts: [CountModel | null, CountModel | null];
  /** One short status line under each fighter's bars; empty when there is nothing to say. */
  lines: [string, string];
  /** A line across the top of the fight, or null. */
  banner: string | null;
}

/** Whole seconds in some ticks, rounded up. */
function secondsOf(ticks: number): number {
  return Math.ceil(ticks / TICKS_PER_SECOND);
}

/** The count of one fighter, or null when it is on its feet or getting up. */
function countOf(state: MatchState, side: 0 | 1, entry: LastManSide): CountModel | null {
  const onCount =
    state.phase === 'fight' && state.fighters[side].action === 'ko' && entry.riseTicks === 0;
  if (!onCount) return null;
  const needed = risePressesNeeded(entry.falls);
  const mashPct =
    needed === null
      ? 0
      : Math.min(PERCENT_SCALE, Math.trunc((entry.presses * PERCENT_SCALE) / needed));
  return { seconds: secondsOf(entry.countTicks), mashPct, final: needed === null };
}

/** What Last Man Standing adds. */
function lastManModel(state: MatchState, rules: LastManRules): ModeHudModel {
  const line = ({ falls }: LastManSide): string =>
    falls > 0 ? fallsLine(falls, LASTMAN_FALLS_TO_LOSE) : '';
  return {
    showTimer: false,
    counts: [countOf(state, 0, rules.sides[0]), countOf(state, 1, rules.sides[1])],
    lines: [line(rules.sides[0]), line(rules.sides[1])],
    banner: null,
  };
}

/** What No Man Standing adds. */
function noMansModel(state: MatchState, rules: NoMansRules): ModeHudModel {
  const line = (side: 0 | 1): string => {
    const { x, z } = state.fighters[side];
    return state.phase === 'fight' && isOutside(rules.safe, x, z) ? OUTSIDE_LINE : '';
  };
  const warned = state.phase === 'fight' && rules.warning !== null;
  return {
    showTimer: false,
    counts: [null, null],
    lines: [line(0), line(1)],
    banner: warned ? shrinkBanner(secondsOf(rules.ticksToStep)) : null,
  };
}

/** The line about a held item. */
function heldLine(held: HeldItem | null): string {
  return held === null ? '' : `${ITEM_LABELS[held.kind]} x${held.hitsLeft}`;
}

/** Classic adds nothing, and this runs every frame, so it is one shared answer. */
const CLASSIC_HUD: ModeHudModel = {
  showTimer: true,
  counts: [null, null],
  lines: ['', ''],
  banner: null,
};

/** Works out what the match's rules add to the HUD. */
export function modeHudModel(state: MatchState): ModeHudModel {
  const { rules } = state;
  switch (rules.kind) {
    case 'classic':
      return CLASSIC_HUD;
    case 'lastman':
      return lastManModel(state, rules);
    case 'nomans':
      return noMansModel(state, rules);
    case 'tlc':
      return {
        showTimer: false,
        counts: [null, null],
        lines: [heldLine(rules.held[0]), heldLine(rules.held[1])],
        banner: null,
      };
  }
}

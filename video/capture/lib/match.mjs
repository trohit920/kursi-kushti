/**
 * Match staging through the game's test hooks: start a match in an arena on virtual time, swap in a
 * match type's rules, and patch fighters (position, health, meters). Rule objects mirror the game's
 * createTlcRules / createNoMansRules (src/core/modes) so the real step and view run them unchanged.
 */
import { pumpUntil } from './frames.mjs';

/** The TLC rules a fresh match starts with (src/core/modes/tlc.ts). */
export function freshTlcRules() {
  return { kind: 'tlc', items: [], held: [null, null], ticksToSpawn: 180, nextItemId: 1 };
}

/** The No Man Standing rules a fresh match starts with (src/core/modes/noMans.ts). */
export function freshNoMansRules() {
  return {
    kind: 'nomans',
    step: 0,
    ticksToStep: 900,
    safe: { minX: 0, maxX: 1600, minZ: 0, maxZ: 900 },
    warning: null,
  };
}

/**
 * Applies a patch to the live state: { rules?, rulesPatch?, fighters?: [patch, patch], ...top-level }.
 * rulesPatch merges into the running rules; items in it are appended to the floor items.
 */
export async function patchState(page, patch) {
  await page.evaluate((change) => {
    const state = window.__neta.getState();
    if (state === null) return;
    const fighters = state.fighters.map((fighter, side) => ({
      ...fighter,
      ...(change.fighters?.[side] ?? {}),
    }));
    const { fighters: _ignored, rulesPatch, ...top } = change;
    const next = { ...state, ...top, fighters };
    if (rulesPatch) {
      const { addItems, ...merge } = rulesPatch;
      const rules = { ...next.rules, ...merge };
      if (addItems) {
        const base = rules.nextItemId ?? 1;
        rules.items = [...rules.items, ...addItems.map((item, i) => ({ id: base + i, ...item }))];
        rules.nextItemId = base + addItems.length;
      }
      next.rules = rules;
    }
    window.__neta.setState(next);
  }, patch);
}

/** Reads the live state's fighters. */
export async function fightersOf(page) {
  return page.evaluate(() => window.__neta.getState()?.fighters ?? []);
}

/**
 * Switches to virtual time, starts arena with the pair, applies rules while still in the intro, and
 * runs until the fight phase. Returns once the first fighting tick is on screen.
 */
export async function startStagedMatch(page, { arena, pair, rules, quality }) {
  await page.evaluate((tier) => {
    window.__vt.enable();
    window.__neta.setQuality(tier);
  }, quality ?? 'high');
  await page.evaluate(([where, ids]) => window.__neta.startIn(where, ids), [arena, pair]);
  await pumpUntil(page, () => page.evaluate(() => window.__neta.getState() !== null), 'match start');
  if (rules) await patchState(page, { rules });
  await pumpUntil(
    page,
    () => page.evaluate(() => window.__neta.getState()?.phase === 'fight'),
    'fight phase',
  );
}

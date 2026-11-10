/**
 * Drives the game's real menus: title, 2 Players, a match type, both fighter picks and the Fight
 * button. Menus run on real time; virtual time starts just before Fight, so the match itself is
 * frame-exact. Also unlocks the paid roster through a save written before the game loads.
 */
import { pumpUntil } from './frames.mjs';

const SAVE_KEY = 'neta-brawls-save';
/** Every fighter the clips feature, unlocked so the select screen can pick them. */
const UNLOCKED = ['mody', 'rahool', 'kejri', 'akhil', 'roach', 'maya', 'shaw'];
const MENU_SETTLE_MS = 700;
const MAX_CURSOR_MOVES = 20;
const CURSOR_STEP_MS = 120;
/** Keys that move each player's select cursor right, and confirm. */
const SELECT_KEYS = [
  { right: 'KeyD', confirm: 'KeyJ', cursor: 'cursor-first' },
  { right: 'ArrowRight', confirm: 'Comma', cursor: 'cursor-second' },
];

/** Source of an init script that writes a save with the roster unlocked, before the game reads it. */
export function unlockedSaveSource() {
  const save = {
    version: 3,
    approval: 0,
    unlocked: UNLOCKED,
    beaten: [],
    leaderboard: [],
    options: { masterVolume: 80, musicVolume: 80, sfxVolume: 80 },
    customFighters: [],
  };
  return `try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(save))}); } catch {}`;
}

/** Leaves the title and opens the main menu. */
export async function passTitle(page) {
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Versus AI' }).waitFor();
}

/** The fighter id under a player's cursor, from the tile's name. */
function cursorId(page, cursorClass) {
  return page.evaluate(
    (name) => document.querySelector(`.tile.${name} .tile-name`)?.textContent?.toLowerCase() ?? null,
    cursorClass,
  );
}

/** Moves one player's cursor right until it rests on id (real time; menus only). */
export async function moveCursor(page, side, id) {
  const keys = SELECT_KEYS[side];
  for (let i = 0; i < MAX_CURSOR_MOVES; i++) {
    if ((await cursorId(page, keys.cursor)) === id) return;
    await page.keyboard.press(keys.right);
    await page.waitForTimeout(CURSOR_STEP_MS);
  }
  throw new Error(`Could not reach ${id} for player ${side + 1}`);
}

/** Moves one player's cursor onto id and confirms. */
export async function pickFighter(page, side, id) {
  await moveCursor(page, side, id);
  await page.keyboard.press(SELECT_KEYS[side].confirm);
  await page.waitForTimeout(MENU_SETTLE_MS);
}

/** Opens the one-player select screen of a match type at a difficulty. */
export async function openVersusAiSelect(page, matchTypeName, difficultyName) {
  await passTitle(page);
  await page.getByRole('button', { name: 'Versus AI' }).click();
  await page.locator('.menu-item', { hasText: matchTypeName }).first().click();
  await page.locator('.menu-item', { hasText: difficultyName }).first().click();
  await page.locator('.roster').waitFor();
  await page.waitForTimeout(MENU_SETTLE_MS);
}

/** Opens the select screen of a match type for two players. */
export async function openTwoPlayerSelect(page, matchTypeName) {
  await passTitle(page);
  await page.getByRole('button', { name: '2 Players' }).click();
  await page.locator('.menu-item', { hasText: matchTypeName }).first().click();
  await page.locator('.roster').waitFor();
  await page.waitForTimeout(MENU_SETTLE_MS);
}

/**
 * Starts a two-player match of a type with the pair, on virtual time, and runs it to the fight
 * phase. Both players are then free to be driven by keys.
 */
export async function startHotseatMatch(page, { matchTypeName, pair, quality }) {
  await openTwoPlayerSelect(page, matchTypeName);
  await pickFighter(page, 0, pair[0]);
  await pickFighter(page, 1, pair[1]);
  const fight = page.getByRole('button', { name: 'Fight!' });
  await fight.waitFor();
  await page.evaluate((tier) => {
    window.__neta.setQuality(tier);
    window.__vt.enable();
  }, quality ?? 'high');
  await fight.evaluate((button) => button.click());
  await pumpUntil(page, () => page.evaluate(() => window.__neta.getState() !== null), 'match start');
  await pumpUntil(
    page,
    () => page.evaluate(() => window.__neta.getState()?.phase === 'fight'),
    'fight phase',
  );
}

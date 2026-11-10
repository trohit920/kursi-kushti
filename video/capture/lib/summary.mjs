/**
 * Pure summaries of a captured clip from its per-frame records: hits landed and taken per fighter
 * (with the frames they happened on), blocks, perfect blocks, supers, seconds on screen, and whether
 * the last frame shows a knockout. No I/O here, so the fairness test can trust the same numbers.
 */

const DOWN_ACTIONS = new Set(['ko']);
const FPS = 30;

/** True when a fighter's screen point sits inside the picture. */
function onScreen(fighter) {
  const screen = fighter.screen;
  if (screen === null || screen === undefined) return false;
  return screen.x >= 0 && screen.x <= 1 && screen.feetY >= 0 && screen.headTopY <= 1;
}

/** Counts per-fighter combat events across the records of one clip. */
export function summarise(records) {
  const ids = records.find((record) => record.fighters.length > 0)?.fighters.map((f) => f.id) ?? [];
  const per = Object.fromEntries(
    ids.map((id) => [id, { landed: 0, taken: 0, landedFrames: [], takenFrames: [], blocked: 0,
      perfectBlocks: 0, supers: 0, specials: 0, framesOnScreen: 0 }]),
  );
  const side = (index) => per[ids[index]];
  for (const record of records) {
    for (const event of record.events) {
      if (event.type === 'hit' && !event.blocked) {
        side(event.attacker).landed += 1;
        side(event.attacker).landedFrames.push(record.frame);
        side(event.defender).taken += 1;
        side(event.defender).takenFrames.push(record.frame);
      } else if (event.type === 'block' || (event.type === 'hit' && event.blocked)) {
        side(event.defender).blocked += 1;
      } else if (event.type === 'perfectBlock') {
        side(event.defender).perfectBlocks += 1;
      } else if (event.type === 'superStart') {
        side(event.fighter).supers += 1;
      } else if (event.type === 'specialStart') {
        side(event.fighter).specials += 1;
      }
    }
    record.fighters.forEach((fighter) => {
      if (onScreen(fighter)) per[fighter.id].framesOnScreen += 1;
    });
  }
  const last = records.at(-1);
  const endsInKo =
    last === undefined ||
    last.phase === 'roundEnd' ||
    last.phase === 'matchEnd' ||
    last.fighters.some((fighter) => DOWN_ACTIONS.has(fighter.action) || fighter.health <= 0);
  const fighters = Object.fromEntries(
    Object.entries(per).map(([id, counts]) => [
      id,
      { ...counts, secondsOnScreen: Math.round((counts.framesOnScreen / FPS) * 100) / 100 },
    ]),
  );
  return {
    fighters,
    endsInKo,
    lastFrame: last === undefined ? null : {
      phase: last.phase,
      actions: last.fighters.map((fighter) => fighter.action),
      health: last.fighters.map((fighter) => fighter.health),
    },
  };
}

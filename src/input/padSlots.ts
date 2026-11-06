/**
 * Decides which connected pad drives which player. Pads keep their player while they stay plugged in,
 * so when one of two people leaves the other does not suddenly steer both fighters.
 */

/** The pad index of player one and player two, or null for none. */
export type PadAssignment = readonly [number | null, number | null];

/**
 * Returns the assignment after a change in connected pad indexes. A pad that stays connected keeps its
 * slot; a new pad takes the lowest free slot; a third pad is ignored. With compact set (only one
 * person plays, as against the AI) a lone pad always moves to player one.
 */
export function assignPads(
  previous: PadAssignment,
  connected: readonly number[],
  compact: boolean,
): PadAssignment {
  const sorted = [...connected].sort((first, second) => first - second);
  const slots: [number | null, number | null] = [
    previous[0] !== null && sorted.includes(previous[0]) ? previous[0] : null,
    previous[1] !== null && sorted.includes(previous[1]) ? previous[1] : null,
  ];
  for (const index of sorted) {
    if (slots.includes(index)) continue;
    const free = slots.indexOf(null);
    if (free >= 0) slots[free] = index;
  }
  if (compact && slots[0] === null) return [slots[1], null];
  return slots;
}

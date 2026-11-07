/**
 * Where a sculpted head looks during a fight. The match camera sits high and fighters stand side-on to
 * it, so a caricature's face would show only as a profile from above; as an animated cartoon does, the
 * head turns partly to the viewer and lifts its chin. Pure angles, in radians.
 */

/** Share of the way a head turns toward the viewer. */
const TURN_SHARE = 0.62;
/** The furthest a head turns on its neck. */
const MOST_TURN = 0.95;
/** How far a head lifts its chin to meet a camera above it. */
export const CHIN_LIFT = 0.34;
/** Share of the body's forward lean that the neck takes back. */
const LEAN_SHARE = 0.55;
/** The most lean the neck takes back, so a body flat on the floor keeps its head with it. */
const MOST_LEAN = 0.4;
const FULL_TURN = Math.PI * 2;

/** Turn of a head on its neck, for a body whose yaw is this; the viewer is at yaw 0. */
export function turnToViewer(bodyYaw: number): number {
  const wrapped = bodyYaw - FULL_TURN * Math.round(bodyYaw / FULL_TURN);
  const turn = -wrapped * TURN_SHARE;
  return Math.max(-MOST_TURN, Math.min(MOST_TURN, turn));
}

/** How far the neck leans back against a body's forward lean. */
export function leanTakenBack(bodyLean: number): number {
  const taken = bodyLean * LEAN_SHARE;
  return Math.max(-MOST_LEAN, Math.min(MOST_LEAN, taken));
}

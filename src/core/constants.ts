/** Shared timing constants for the deterministic core. */

/** Simulation ticks per second of real time. */
export const TICKS_PER_SECOND = 60;

/** Maximum simulation steps run for one rendered frame; excess time is dropped. */
export const MAX_STEPS_PER_FRAME = 5;

/** Milliseconds per second, for tick-length arithmetic. */
export const MS_PER_SECOND = 1000;

/** Arena width in world units (x runs 0..ARENA_WIDTH). */
export const ARENA_WIDTH = 1600;

/** Arena depth in world units (z runs 0..ARENA_DEPTH, away from the viewer as z falls). */
export const ARENA_DEPTH = 900;

/** Half the horizontal extent of a fighter body, in world units; also its hurtbox radius on the floor. */
export const FIGHTER_HALF_WIDTH = 40;

/** Fighter body height in world units. */
export const FIGHTER_HEIGHT = 180;

/** Starting x of fighter 0 and fighter 1, in world units. */
export const START_X: readonly [number, number] = [500, 1100];

/** Starting z of both fighters: the middle line of the arena, in world units. */
export const START_Z = 450;

/** Lateral half-size of a melee hit's floor box, in world units. */
export const HIT_HALF_DEPTH = 35;

/**
 * Lateral half-size of a special's floor box, in world units. With the 40 unit hurtbox radius a
 * defender must reach 95 units from the centre line, which a speed 6 walker does in 16 steps, so a
 * 12 tick human reaction still escapes a startup 30 special (ruling R40; see the dodge window tests).
 */
export const SPECIAL_ZONE_HALF_DEPTH = 55;

/** Lateral half-size of a super's floor box, in world units: wide, so only an early sidestep escapes it. */
export const SUPER_ZONE_HALF_DEPTH = 140;

/** Share of the walking speed each axis gets on a diagonal, in thousandths. */
export const DIAGONAL_WALK_PERMILLE = 707;

/** Horizontal walking speed in world units per tick. */
export const WALK_SPEED = 6;

/** Initial upward velocity of a jump in world units per tick. */
export const JUMP_VELOCITY = 20;

/** Downward acceleration in world units per tick squared. */
export const GRAVITY = 1;

/**
 * Starting and maximum health of a fighter. Raised from 1000 so that AI-versus-AI rounds last
 * about 33 seconds of the 60 allowed; at 1000 the median round ended in 11 seconds.
 */
export const MAX_HEALTH = 3000;

/** Ticks in a round of fighting (60 seconds). */
export const ROUND_TICKS = 3600;

/**
 * Hard limit of a fight with no clock (five minutes): when it runs out the fight is decided by health
 * share, so a mode can never hang. Players see no timer; a real fight should end well before this.
 */
export const MODE_TICK_LIMIT = 18000;

/** Ticks of the intro before each round, during which inputs are ignored. */
export const INTRO_TICKS = 120;

/** Ticks the round result is shown before the next round or the match end. */
export const ROUND_END_TICKS = 150;

/** Round wins needed to take the match. */
export const ROUNDS_TO_WIN = 2;

/** Maximum number of rounds played in a match. */
export const MAX_ROUNDS = 5;

/** Rounds in a fight decided by the first fall, such as each fight of a Rally Rumble. */
export const MAX_ROUNDS_SINGLE_FALL = 1;

/** Special meter value at which a special is ready. */
export const SPECIAL_MAX = 1200;

/** Default special meter gained per fight tick when a fighter does not set its own. */
export const DEFAULT_SPECIAL_RECHARGE = 2;

/** Super meter value at which a super is ready. */
export const SUPER_MAX = 2500;

/** Idle ticks after a connected hit before the chain is dropped. */
export const CHAIN_WINDOW_TICKS = 20;

/** Hits in a full chain; the last one may be a finisher. */
export const CHAIN_LENGTH = 3;

/**
 * Extra recovery ticks after the last hit of a full chain connects. Without it a mashing attacker
 * could land a new opener the moment the defender's hitstun ended, locking them in for good. The
 * escape-window tests measure the free ticks this leaves the defender.
 */
export const FULL_CHAIN_RECOVERY_BONUS = 17;

/**
 * Extra recovery ticks after a move breaks a guard (finishers, specials and supers). A guard-broken
 * defender is helpless for GUARD_BROKEN_TICKS, longer than most recoveries, so without it the
 * attacker could open again before the defender is free. The escape-window tests measure the result.
 */
export const GUARD_BREAK_RECOVERY_BONUS = 10;

/**
 * Ticks an attack press made during a stun or a recovery is remembered. If the fighter becomes free
 * within this many ticks the press fires on the first free tick, so a counter-attack can be timed by
 * a person; an older press is lost.
 */
export const ATTACK_INPUT_BUFFER_TICKS = 5;

/**
 * Forward knockback an attacker gets when it starts the 2nd or 3rd hit of a chain (a lunge).
 * 13 is the smallest value that lands every signature combo from every connecting gap.
 */
export const CHAIN_LUNGE_KNOCKBACK = 13;

/** Damage taken is divided by this to get the super meter it fills. */
export const SUPER_GAIN_DIVISOR_TAKEN = 2;

/** Lowest point of an attack hitbox above the attacker feet, in world units. */
export const HITBOX_BOTTOM = 60;

/** Highest point of an attack hitbox above the attacker feet, in world units. */
export const HITBOX_TOP = 160;

/** Divisor used to find the vertical middle of the hitbox. */
export const MIDPOINT_DIVISOR = 2;

/** Damage dealt through a normal block is the move damage divided by this (chip damage). */
export const CHIP_DIVISOR = 4;

/**
 * A parry pressed at most this many ticks before a hit lands is a perfect block. The press tick
 * itself is tick 0, so a press 8 ticks before impact is perfect and 9 ticks before is a normal block.
 */
export const PERFECT_BLOCK_WINDOW_TICKS = 8;

/** Hitstun, in ticks, of an attacker whose hit was perfectly blocked. */
export const PERFECT_STUN_TICKS = 30;

/** Super meter a defender gains for a perfect block. */
export const PERFECT_SUPER_BONUS = 250;

/**
 * After a fresh parry press, another press within this many ticks makes a normal block with no
 * perfect window, so mashing parry cannot farm perfect blocks. A perfect block clears it.
 */
export const PARRY_REPRESS_LOCKOUT_TICKS = 30;

/** Ticks a defender stays guard broken after a guard-break hit lands on a block. */
export const GUARD_BROKEN_TICKS = 40;

/** A blocked hit pushes the defender back by the move knockback divided by this. */
export const BLOCK_KNOCKBACK_DIVISOR = 2;

/** A special or super zone only hits targets whose feet are below this height, in world units. */
export const ZONE_MAX_HIT_Y = 120;

/** Percentages are expressed out of this many. */
export const PERCENT_SCALE = 100;

/** On a Roll: extra outgoing damage per stack, in percent of the base damage. */
export const ROLL_PCT_PER_STACK = 5;

/** On a Roll: the most stacks a fighter can hold. */
export const ROLL_MAX_STACKS = 5;

/** Firewall Patch: damage the shield absorbs before it breaks; it starts each round full. */
export const SHIELD_HP = 80;

/** Firewall Patch: ticks from the moment the shield breaks until it returns full. */
export const SHIELD_COOLDOWN_TICKS = 600;

/** Thick Skin: percent of incoming damage ignored. */
export const THICK_SKIN_REDUCTION_PCT = 15;

/** Thick Skin: ticks until the no-flinch armour is ready again after it absorbs a hit. */
export const ARMOR_COOLDOWN_TICKS = 360;

/** Thick Skin: walking speed in world units per tick (slower than the default). */
export const THICK_SKIN_WALK_SPEED = 5;

/** Family Seat: health a fighter wakes up with after surviving a lethal hit. */
export const FAMILY_SEAT_HEALTH = 450;

/** Home Turf: extra outgoing damage while standing on the home half, in percent of base damage. */
export const HOME_TURF_BONUS_PCT = 20;

/** Home Turf: x that splits the arena into a left half (below it) and a right half (at or above). */
export const ARENA_MIDDLE_X = ARENA_WIDTH / 2;

/** Red Tape: percent of walking speed a slowed fighter loses. */
export const RED_TAPE_SLOW_PCT = 33;

/** Red Tape: ticks the slow lasts after a connected hit. */
export const RED_TAPE_SLOW_TICKS = 120;

/** Hostel Hustle: special meter gained per fight tick. */
export const HOSTEL_SPECIAL_RECHARGE = 3;

/** Hostel Hustle: walking speed in world units per tick. */
export const HOSTEL_WALK_SPEED = 7;

/** Hostel Hustle: maximum health as a percent of MAX_HEALTH. */
export const HOSTEL_HEALTH_PCT = 90;

/** Retake: perfect-block window in ticks (the default is PERFECT_BLOCK_WINDOW_TICKS). */
export const RETAKE_WINDOW_TICKS = 14;

/** Retake: super meter earned for a perfect block (the default is PERFECT_SUPER_BONUS). */
export const RETAKE_SUPER_BONUS = 500;

/** Gameplay tuning in one place. */

/** A prop fits if its footprint radius is under this fraction of the hole's radius. */
export const FIT_RATIO = 0.9;
/**
 * A prop starts falling once its center is this deep inside the hole's edge,
 * as a fraction of its own radius. 0.5 = up to half the prop may overhang.
 */
export const EDGE_MARGIN = 0.5;

/** Radius with nothing swallowed. */
export const START_RADIUS = 0.9;
/** radius² = START_RADIUS² + GROWTH * mass (growth by area). */
export const GROWTH = 0.2;

/** A hole must be this many times bigger (radius) to eat another hole. */
export const EAT_RATIO = 1.15;
/** The smaller hole's center must be this far inside the bigger one's rim (× small radius). */
export const HOLE_EAT_MARGIN = 0.4;
/** Fraction of the victim's mass the eater gains, plus a flat bonus. */
export const MASS_TRANSFER = 0.6;
export const EAT_BONUS = 3;

/** Seconds before an eaten hole comes back. */
export const RESPAWN_DELAY = 3;
/** Seconds a fresh hole can't eat or be eaten. */
export const SPAWN_PROTECTION = 3;

export const BOT_COUNT = 7;
export const COUNTDOWN = 3;

/** Score shown to players for a given mass. */
export const scoreOf = (mass: number) => Math.round(mass * 10);

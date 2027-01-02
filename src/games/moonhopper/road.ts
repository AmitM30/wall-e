/**
 * The road as a number line: where each tile lies, and which tile a finger means.
 * It knows nothing of Phaser, so that it can be tested.
 */

const LEFT = 24;
const RIGHT = 1000;

/** The top and bottom of the tiles. */
export const TILE_TOP = 500;
export const TILE_BOTTOM = 656;

/** A finger counts on the road from a little above the tiles to a good way below them. */
const BAND = { top: 470, bottom: 710 };
/** A finger already on the road stays on it this much further out, and is off it beyond. */
const SLIDE = 40;
/** A finger has to be this far into the next tile before the choice moves: it wobbles as it lifts. */
const STICK = 6;

export interface Road {
  /** The last number: tiles go from 0 to this. */
  last: number;
  tileW: number;
}

export function makeRoad(last: number): Road {
  return { last, tileW: (RIGHT - LEFT) / (last + 1) };
}

/** The middle of tile `n`. */
export const tileX = (road: Road, n: number): number => LEFT + road.tileW * (n + 0.5);

const nearest = (road: Road, x: number): number => Math.max(0, Math.min(road.last, Math.floor((x - LEFT) / road.tileW)));

/** The tile a press at (x, y) means; null if it is not on the road. A near miss means the nearest. */
export function pressedTile(road: Road, x: number, y: number): number | null {
  if (y < BAND.top || y > BAND.bottom || x < LEFT - 16 || x > RIGHT + 16) return null;
  return nearest(road, x);
}

/** The tile a finger that is down means now, having meant `held`. Null once it has left the road. */
export function slidTile(road: Road, held: number | null, x: number, y: number): number | null {
  if (y < BAND.top - SLIDE || y > BAND.bottom + SLIDE) return null;
  const at = nearest(road, x);
  if (held === null || at === held) return at;
  return Math.abs(x - tileX(road, held)) > road.tileW / 2 + STICK ? at : held;
}

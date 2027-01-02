/**
 * Where the hub's rows of games go, and how a row with more games than fit
 * slides sideways. Pure: no drawing.
 */

/**
 * The room between the player's badge and the strip with the family's buildings. A tile's glow
 * reaches 14 below BOTTOM, and the strip's first words begin at 465: 16 clear pixels between them.
 */
const TOP = 122;
const BOTTOM = 435;
const MAX_ROW = 150;

export const TILE_W = 262;
export const TILE_GAP = 24;
const STEP = TILE_W + TILE_GAP;
/** Left edge of a row's first tile; the path's own picture stands before it. */
export const FIRST_X = 130;
const VIEW_RIGHT = 1008;

/** The top of each row and their common height. Fewer rows are taller, and stand in the middle. */
export function rowBoxes(count: number): { tops: number[]; h: number } {
  const gap = count > 2 ? 16 : 22;
  const h = Math.min(MAX_ROW, Math.floor((BOTTOM - TOP - (count - 1) * gap) / Math.max(1, count)));
  const top = TOP + Math.floor((BOTTOM - TOP - count * h - (count - 1) * gap) / 2);
  return { tops: Array.from({ length: count }, (_, i) => top + i * (h + gap)), h };
}

/** Centre of the tile at this place in its row, before any sliding. */
export const tileX = (index: number): number => FIRST_X + index * STEP + TILE_W / 2;

/** How far a row of this many games can slide. 0 when they all fit. */
export const maxSlide = (count: number): number => Math.max(0, count * STEP - TILE_GAP - (VIEW_RIGHT - FIRST_X));

/** The places a row comes to rest: a tile at the left edge, or the last tile at the right. */
export function slideStops(count: number): number[] {
  const max = maxSlide(count);
  const stops: number[] = [];
  for (let x = 0; x < max; x += STEP) stops.push(x);
  return [...stops, max];
}

/** The resting place nearest to where a finger let go. */
export const nearestStop = (count: number, x: number): number =>
  slideStops(count).reduce((best, stop) => (Math.abs(stop - x) < Math.abs(best - x) ? stop : best));

/** A finger that has gone this far when it lets go has flicked the row. */
export const FLICK = 40;

/**
 * Where a row comes to rest when the finger lets go at x, having travelled so far
 * towards the later games (less than 0: towards the earlier ones). A flick goes on
 * to the next stop that way, anything shorter to the nearest.
 */
export function restingStop(count: number, x: number, travel: number): number {
  if (Math.abs(travel) < FLICK) return nearestStop(count, x);
  const way = travel > 0 ? 1 : -1;
  // From just behind x, so that a finger already on a stop stays there.
  return nextStop(count, x - 2 * way, way);
}

/** One tile further, or back: what the arrows at a row's ends do. */
export function nextStop(count: number, x: number, way: 1 | -1): number {
  const stops = slideStops(count);
  const further = way > 0 ? stops.find((s) => s > x + 1) : [...stops].reverse().find((s) => s < x - 1);
  return further ?? x;
}

/** Where a row starts: with the tile to point at in view, and the one before it if there is one. */
export const slideTo = (count: number, index: number | null): number =>
  nearestStop(count, Math.min(maxSlide(count), Math.max(0, ((index ?? 0) - 1) * STEP)));

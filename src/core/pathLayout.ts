/**
 * Where everything on a level path goes, for any number of stops. It knows nothing of
 * Phaser, so that a test can check that a long path still fits.
 */

export interface PathLayout {
  /** The middle of each stop, from left to right. Every other one is higher. */
  stops: { x: number; y: number }[];
  /** Radius of a stop. */
  r: number;
  starR: number;
  /** From the middle of a stop down to the middle of its stars. */
  starsY: number;
  /** From the middle of a stop down to the top of its name. */
  nameY: number;
  /** The room a name has, on one line or two. */
  nameW: number;
  nameSize: number;
}

const LOW_Y = 400;
const HIGH_Y = 310;
/** A small finger finds a stop this wide. */
const MIN_R = 42;
const MAX_R = 62;
const MAX_GAP = 181;
/** From the edge of the screen to the middle of the first and last stop. */
const EDGE = 76;

export function pathLayout(count: number, screenW: number): PathLayout {
  const gap = Math.min(MAX_GAP, (screenW - 2 * EDGE) / (count - 1));
  const r = Math.max(MIN_R, Math.min(MAX_R, gap * 0.4));
  const starR = Math.min(15, r / 4);
  const starsY = r + 2 * starR;
  const x = (i: number) => screenW / 2 + (i - (count - 1) / 2) * gap;
  return {
    stops: Array.from({ length: count }, (_, i) => ({ x: x(i), y: i % 2 === 0 ? LOW_Y : HIGH_Y })),
    r,
    starR,
    starsY,
    nameY: starsY + 2 * starR,
    // The name of a high stop hangs between its two low neighbours.
    nameW: 2 * Math.min(gap - r - 6, x(0) - 6),
    nameSize: gap > 140 ? 20 : 17,
  };
}

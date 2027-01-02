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
/** Extra room before a stop that begins a new group. */
const GROUP_GAP = 20;

/**
 * The room for the name of stop `i`. A stop that is a group of its own has a board no wider than
 * itself behind it (the Lander), so its name wraps before it reaches the edges.
 */
export function nameRoom({ stops, r, nameW }: PathLayout, i: number, breaks: number[]): number {
  const alone = (i === 0 || breaks.includes(i)) && (i === stops.length - 1 || breaks.includes(i + 1));
  return alone ? Math.min(nameW, 2 * r + 4) : nameW;
}

/** `breaks` are the places of the stops that begin a new group, which stands a little apart. */
export function pathLayout(count: number, screenW: number, breaks: number[] = []): PathLayout {
  const extra = breaks.length * GROUP_GAP;
  const gap = Math.min(MAX_GAP, (screenW - 2 * EDGE - extra) / (count - 1));
  const r = Math.max(MIN_R, Math.min(MAX_R, gap * 0.4));
  const starR = Math.min(15, r / 4);
  const starsY = r + 2 * starR;
  const first = (screenW - (count - 1) * gap - extra) / 2;
  const x = (i: number) => first + i * gap + breaks.filter((b) => b <= i).length * GROUP_GAP;
  return {
    stops: Array.from({ length: count }, (_, i) => ({ x: x(i), y: i % 2 === 0 ? LOW_Y : HIGH_Y })),
    r,
    starR,
    starsY,
    nameY: starsY + 2 * starR,
    // The name of a high stop hangs between its two low neighbours.
    nameW: 2 * Math.min(gap - r - 6, x(0) - 6),
    nameSize: gap > 140 ? 20 : gap > 100 ? 17 : 16,
  };
}

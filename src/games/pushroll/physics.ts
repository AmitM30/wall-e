/**
 * Push and Roll physics: one dimension, fixed time step, no engine.
 *
 * Distances are in posts: one post is one metre of the track. Behind the start line (x < 0) a
 * launcher's rail or a ramp speeds the cart up with the same force over its whole length, so a
 * pull of twice the length gives twice the energy. From the line on, friction slows the cart by
 * the same amount at every speed. So the distance is
 *
 *   clicks / (mass x friction)      with a launcher
 *   clicks / friction               down a ramp, where weight does not matter
 *
 * and a child can work it out instead of guessing.
 */

export type Ground = 'ice' | 'grass' | 'sand';

/** How much each ground holds the cart back, beside grass. */
export const FRICTION: Record<Ground, number> = { ice: 0.5, grass: 1, sand: 2 };

/** The pull, and the ramp, have this many clicks. */
export const CLICKS = 12;
/** The length of one click of rail or ramp, in posts. */
export const CLICK_LENGTH = 0.3;
/** How fast grass slows the cart, in posts per second squared. Rolls then take about 1.5 to 3 seconds. */
export const GRASS_SLOWING = 3.5;
/** Where the soft bale stands. */
export const TRACK_END = 13;
export const DT = 1 / 120;

export interface Zone {
  /** Where this ground begins, in posts. It lasts to where the next one begins. */
  from: number;
  ground: Ground;
}

export interface Track {
  start: 'launcher' | 'ramp';
  /** In order, the first from 0. */
  zones: Zone[];
}

export interface Cart {
  t: number;
  x: number;
  v: number;
  /** 1 is the empty cart, 2 the loaded one. */
  mass: number;
  stopped: boolean;
  /** Whether it was the bale that stopped it. */
  bale: boolean;
}

/** A cart let go after `clicks` of pull or ramp. */
export function release(clicks: number, mass = 1): Cart {
  return { t: 0, x: -clicks * CLICK_LENGTH, v: 0, mass, stopped: clicks <= 0, bale: false };
}

export function groundAt(track: Track, x: number): Ground {
  let ground = track.zones[0].ground;
  for (const z of track.zones) if (x >= z.from) ground = z.ground;
  return ground;
}

/** The stretch from `from` to `to`, cut where the ground changes. Nothing before the start line. */
export function groundSpans(track: Track, from: number, to: number): { ground: Ground; from: number; to: number }[] {
  return track.zones
    .map((zone, i) => ({
      ground: zone.ground,
      from: Math.max(from, zone.from),
      to: Math.min(to, track.zones[i + 1]?.from ?? Infinity),
    }))
    .filter((span) => span.to > span.from);
}

function acceleration(cart: Cart, track: Track): number {
  if (cart.x >= 0) return -GRASS_SLOWING * FRICTION[groundAt(track, cart.x)];
  // The push on the rail: one click of it gives what grass takes away over one post.
  const push = GRASS_SLOWING / CLICK_LENGTH;
  return track.start === 'ramp' ? push : push / cart.mass;
}

/**
 * One step of time. Where the force changes within it (the start line, a new ground, the bale,
 * or standing still) the step is cut there, so that a roll ends exactly where the sum says.
 */
export function step(cart: Cart, track: Track, dt = DT): Cart {
  let { x, v } = cart;
  let { stopped, bale } = cart;
  let left = stopped ? 0 : dt;
  while (left > 1e-12 && !stopped) {
    const a = acceleration({ ...cart, x, v }, track);
    const edge = x < 0 ? 0 : Math.min(TRACK_END, ...track.zones.map((z) => z.from).filter((from) => from > x));
    // Time to the next edge, if the cart gets there, and time until it stands still.
    const reach = v * v + 2 * a * (edge - x);
    const toEdge = reach >= 0 ? (Math.sqrt(reach) - v) / a : Infinity;
    const toRest = a < 0 ? v / -a : Infinity;
    const part = Math.min(left, toEdge, toRest);
    const nextV = v + a * part;
    x = part === toEdge ? edge : x + v * part + (a * part * part) / 2;
    v = Math.max(0, nextV);
    left -= part;
    if (x >= TRACK_END) {
      bale = v > 1e-6;
      stopped = true;
      v = 0;
    } else if (part === toRest) {
      stopped = true;
      v = 0;
    }
  }
  return { ...cart, t: cart.t + dt - left, x, v, stopped, bale };
}

/** A whole roll: where the cart comes to rest, and after how long. */
export function roll(track: Track, clicks: number, mass = 1): Cart {
  let cart = release(clicks, mass);
  for (let i = 0; i < 120 * 60 && !cart.stopped; i++) cart = step(cart, track);
  return cart;
}

import type { Stage } from './stages';

/**
 * Lunar Lander physics: one dimension, Newton's second law, fixed time step.
 * Written by hand (no physics engine) so every number on screen can be
 * explained: net force = thrust - weight, acceleration = net force / mass.
 */

export interface Paper {
  q: string;
  a: string;
  /** What the question is after, if "Look closer" has it among its sums: the sums that give it away are left out. */
  asks?: 'weight' | 'net';
}

export interface Mission {
  /** The number in the mission's key, `lander:1`. Not its place on the path. */
  id: number;
  name: string;
  /** How far the ideas have come: decides what this mission may show. */
  stage: Stage;
  body: string;
  /** Surface gravity in m/s^2. */
  g: number;
  /** Lander mass in kg (fuel mass is ignored to keep the sums simple). */
  mass: number;
  /** Engine thrust in newtons. */
  thrust: number;
  /** Start height in metres and start velocity in m/s (negative = falling). */
  h0: number;
  v0: number;
  /** Tank size, in seconds of burn. */
  tank: number;
  /** Touch down at or below this speed, in m/s. */
  safeSpeed: number;
  /** The engine is set with a lever, and stays where it is left. Without one it is on while held. */
  lever?: boolean;
  /** As high as the lander can go, in metres: the top of the sky on screen. Just above the start if left out. */
  ceiling?: number;
  /** Optional budget: use at most this fraction of the tank. */
  fuelLimit?: number;
  /** Three-star target: use at most this fraction of the tank. */
  par: number;
  goal: string;
  hint: string;
  /** Paper questions for after a landing, which take turns. They only ask what the stage has taught. */
  paper?: Paper[];
  skillId: string;
  difficulty: number;
}

export interface LanderState {
  t: number;
  h: number;
  v: number;
  /** Seconds of burn left. */
  fuel: number;
  /** How hard the engine pushes now, 0 to 1. */
  level: number;
  burning: boolean;
  landed: boolean;
  /** For how many seconds it has hung or risen high up, without being pushed less than the pull. */
  hung: number;
}

export const DT = 1 / 120;

export function initialState(m: Mission): LanderState {
  return { t: 0, h: m.h0, v: m.v0, fuel: m.tank, level: 0, burning: false, landed: false, hung: 0 };
}

export const weight = (m: Mission): number => m.mass * m.g;

export const ceilingOf = (m: Mission): number => m.ceiling ?? m.h0 * 1.12;

/** The engine level whose push is as long as the pull. */
export const matchLevel = (m: Mission): number => weight(m) / m.thrust;

/** A push this close to the pull, as a part of it, clicks into place as the same. */
export const DETENT = 0.06;

/** The engine level for a lever held at `at`, from 0 to 1. */
export function leverLevel(m: Mission, at: number): number {
  const level = Math.max(0, Math.min(1, at));
  const match = matchLevel(m);
  return Math.abs(level - match) <= DETENT * match ? match : level;
}

/** How fast the Up and Down keys move the lever, in parts of it a second. */
export const KEY_RATE = 0.4;

/**
 * The lever after a key has moved it from `from` by `by`. Where it reaches the match it stops
 * there, and `stop` asks for the key to be let go before it moves on: nobody can be quick enough.
 */
export function leverByKey(m: Mission, from: number, by: number): { at: number; stop: boolean } {
  const to = Math.max(0, Math.min(1, from + by));
  const match = matchLevel(m);
  const reaches = leverLevel(m, from) !== match && (leverLevel(m, to) === match || (from - match) * (to - match) < 0);
  return reaches ? { at: match, stop: true } : { at: to, stop: false };
}

/** Falling slower than this, in m/s, and higher than this, in metres, a lander is not coming down. */
const HANG_SPEED = 0.4;
const HANG_HEIGHT = 0.5;
/** After this many seconds of that, the screen shows that the push has to be less. */
const HANG_SECONDS = 2;
export const isStuck = (s: LanderState): boolean => s.hung >= HANG_SECONDS;

/** The lever a pilot would set to end up falling at `speed`: more push the further it is from that. */
export const leverToward = (m: Mission, falling: number, speed: number): number =>
  leverLevel(m, matchLevel(m) + (1.5 * (falling - speed) * m.mass) / m.thrust);

/** Net upward force in newtons (negative means net force is downward), with the engine at `level`. */
export const netForce = (m: Mission, level: number): number => level * m.thrust - weight(m);

/**
 * Advance one fixed step with semi-implicit Euler. Returns a new state.
 * `want` is how hard the engine is asked to push, 0 to 1. Fuel burns in proportion to it.
 */
export function step(s: LanderState, want: number, m: Mission, dt = DT): LanderState {
  if (s.landed) return s;
  const level = s.fuel > 0 ? want : 0;
  const burning = level > 0;
  const a = netForce(m, level) / m.mass;
  let v = s.v + a * dt;
  let h = s.h + v * dt;
  const fuel = burning ? Math.max(0, s.fuel - level * dt) : s.fuel;
  // A soft ceiling keeps the lander on screen if someone burns upward.
  const ceiling = ceilingOf(m);
  if (h > ceiling) {
    h = ceiling;
    v = Math.min(v, 0);
  }
  let landed = false;
  if (h <= 0) {
    h = 0;
    landed = true;
  }
  const hangs = !landed && h > HANG_HEIGHT && v > -HANG_SPEED && netForce(m, level) >= 0;
  return { t: s.t + dt, h, v, fuel, level, burning, landed, hung: hangs ? s.hung + dt : 0 };
}

export type Outcome = 'landed' | 'overfuel' | 'crash';

export function fuelUsedFrac(m: Mission, s: LanderState): number {
  return (m.tank - s.fuel) / m.tank;
}

/** Land at this speed or slower (m/s) for the second star: half of what is safe. */
export const gentleSpeed = (m: Mission): number => m.safeSpeed / 2;

/**
 * Stars for a flight: one for a safe landing inside the rules, a second for
 * a gentle touchdown, a third for also beating the fuel target.
 */
export function starsForFlight(m: Mission, outcome: Outcome, speed: number, usedFrac: number): number {
  if (outcome !== 'landed') return 0;
  const gentle = speed <= gentleSpeed(m);
  return 1 + (gentle ? 1 : 0) + (gentle && thrifty(m, usedFrac) ? 1 : 0);
}

export function judge(m: Mission, touchdownSpeed: number, usedFrac: number): Outcome {
  if (touchdownSpeed > m.safeSpeed) return 'crash';
  if (overBudget(m, usedFrac)) return 'overfuel';
  return 'landed';
}

/** Used no more fuel than the third star allows. */
const thrifty = (m: Mission, usedFrac: number): boolean => usedFrac <= m.par + 1e-9;

export const overBudget = (m: Mission, usedFrac: number): boolean =>
  m.fuelLimit !== undefined && usedFrac > m.fuelLimit + 1e-9;

/** What a touchdown at this speed would be worth: too fast, safe (one star) or gentle (two). */
export type SpeedLook = 'fast' | 'safe' | 'gentle';

export function speedLook(m: Mission, speed: number): SpeedLook {
  // Asked with a whole tank used, so that only the speed counts.
  const stars = starsForFlight(m, judge(m, speed, 0), speed, 1);
  return stars === 0 ? 'fast' : stars === 1 ? 'safe' : 'gentle';
}

/** The star beside the speed: lit when touching down now would score the gentle star. */
export const speedStar = (m: Mission, speed: number, usedFrac: number): boolean =>
  starsForFlight(m, judge(m, speed, usedFrac), speed, usedFrac) >= 2;

/**
 * The third star's fuel target, as the star on the tank. A first flight has one
 * goal, to land, so there is no star until the child has one on this mission.
 */
export type TankStar = 'none' | 'lit' | 'out';

export function tankStar(m: Mission, starsHeld: number, usedFrac: number): TankStar {
  if (starsHeld === 0) return 'none';
  return thrifty(m, usedFrac) ? 'lit' : 'out';
}

/**
 * A simple "wait, then brake hard" pilot, which with a lever keeps correcting it instead.
 * It is used by the tests to prove that every mission can be completed, with fuel to spare.
 */
export function autopilot(m: Mission, targetSpeed = gentleSpeed(m)): { speed: number; usedFrac: number; time: number } {
  let s = initialState(m);
  const aNet = netForce(m, 1) / m.mass;
  for (let i = 0; i < 120 * 600 && !s.landed; i++) {
    const falling = -s.v;
    const stopDistance = (falling * falling - targetSpeed * targetSpeed) / (2 * aNet);
    const burn = falling > targetSpeed && stopDistance >= s.h - 0.05;
    s = step(s, m.lever ? leverToward(m, falling, targetSpeed) : burn ? 1 : 0, m);
  }
  return { speed: Math.abs(s.v), usedFrac: fuelUsedFrac(m, s), time: s.t };
}

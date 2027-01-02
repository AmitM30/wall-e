import type { Stage } from './stages';

/**
 * Lunar Lander physics: one dimension, Newton's second law, fixed time step.
 * Written by hand (no physics engine) so every number on screen can be
 * explained: net force = thrust - weight, acceleration = net force / mass.
 */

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
  /** Optional budget: use at most this fraction of the tank. */
  fuelLimit?: number;
  /** Three-star target: use at most this fraction of the tank. */
  par: number;
  goal: string;
  hint: string;
  /** A paper question for after the landing, and its answer. Only asks what the stage has taught. */
  paper?: { q: string; a: string };
  skillId: string;
  difficulty: number;
}

export interface LanderState {
  t: number;
  h: number;
  v: number;
  /** Seconds of burn left. */
  fuel: number;
  burning: boolean;
  landed: boolean;
}

export const DT = 1 / 120;

export function initialState(m: Mission): LanderState {
  return { t: 0, h: m.h0, v: m.v0, fuel: m.tank, burning: false, landed: false };
}

export const weight = (m: Mission): number => m.mass * m.g;

/** Net upward force in newtons (negative means net force is downward). */
export const netForce = (m: Mission, burning: boolean): number =>
  (burning ? m.thrust : 0) - weight(m);

/** Advance one fixed step with semi-implicit Euler. Returns a new state. */
export function step(s: LanderState, wantBurn: boolean, m: Mission, dt = DT): LanderState {
  if (s.landed) return s;
  const burning = wantBurn && s.fuel > 0;
  const a = netForce(m, burning) / m.mass;
  let v = s.v + a * dt;
  let h = s.h + v * dt;
  const fuel = burning ? Math.max(0, s.fuel - dt) : s.fuel;
  // A soft ceiling keeps the lander on screen if someone burns upward.
  const ceiling = m.h0 * 1.12;
  if (h > ceiling) {
    h = ceiling;
    v = Math.min(v, 0);
  }
  let landed = false;
  if (h <= 0) {
    h = 0;
    landed = true;
  }
  return { t: s.t + dt, h, v, fuel, burning, landed };
}

export type Outcome = 'landed' | 'overfuel' | 'crash';

export function fuelUsedFrac(m: Mission, s: LanderState): number {
  return (m.tank - s.fuel) / m.tank;
}

/** Land more gently than this (m/s) for the second star. */
export const GENTLE_SPEED = 1;

/**
 * Stars for a flight: one for a safe landing inside the rules, a second for
 * a gentle touchdown, a third for also beating the fuel target.
 */
export function starsForFlight(m: Mission, outcome: Outcome, speed: number, usedFrac: number): number {
  if (outcome !== 'landed') return 0;
  const gentle = speed <= GENTLE_SPEED;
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
 * A simple "wait, then brake hard" pilot. It is used by the tests to prove
 * that every mission can be completed, with fuel to spare.
 */
export function autopilot(m: Mission, targetSpeed = 1): { speed: number; usedFrac: number; time: number } {
  let s = initialState(m);
  const aNet = netForce(m, true) / m.mass;
  for (let i = 0; i < 120 * 600 && !s.landed; i++) {
    const falling = -s.v;
    const stopDistance = (falling * falling - targetSpeed * targetSpeed) / (2 * aNet);
    const burn = falling > targetSpeed && stopDistance >= s.h - 0.05;
    s = step(s, burn, m);
  }
  return { speed: Math.abs(s.v), usedFrac: fuelUsedFrac(m, s), time: s.t };
}

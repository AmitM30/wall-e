import { describe, expect, it } from 'vitest';
import { fracText, nearestFraction } from '../src/games/lander/fractions';
import { MISSIONS } from '../src/games/lander/missions';
import { GENTLE_SPEED, autopilot, initialState, judge, netForce, overBudget, speedLook, speedStar, starsForFlight, step, tankStar, weight } from '../src/games/lander/physics';

describe('lander physics', () => {
  const m1 = MISSIONS[0];

  it('free fall matches v = g t and h = h0 - g t^2 / 2', () => {
    let s = initialState(m1);
    for (let i = 0; i < 240; i++) s = step(s, false, m1); // 2 seconds
    expect(s.v).toBeCloseTo(-m1.g * 2, 1);
    expect(s.h).toBeCloseTo(m1.h0 - 0.5 * m1.g * 4, 0);
    expect(s.fuel).toBe(m1.tank);
  });

  it('net force is thrust minus weight', () => {
    expect(weight(m1)).toBeCloseTo(1620);
    expect(netForce(m1, true)).toBeCloseTo(2380);
    expect(netForce(m1, false)).toBeCloseTo(-1620);
  });

  it('burning uses fuel and an empty tank gives no thrust', () => {
    let s = initialState({ ...m1, tank: 0.5 });
    for (let i = 0; i < 120; i++) s = step(s, true, { ...m1, tank: 0.5 });
    expect(s.fuel).toBe(0);
    expect(s.burning).toBe(false);
  });

  it('a lander that never burns crashes', () => {
    let s = initialState(m1);
    while (!s.landed) s = step(s, false, m1);
    expect(judge(m1, Math.abs(s.v), 0)).toBe('crash');
  });

  it('every mission can be completed with fuel to spare', () => {
    for (const m of MISSIONS) {
      const run = autopilot(m);
      expect(run.speed, `mission ${m.id} speed`).toBeLessThanOrEqual(m.safeSpeed);
      const budget = m.fuelLimit ?? 1;
      expect(run.usedFrac, `mission ${m.id} fuel`).toBeLessThan(budget - 0.08);
      expect(judge(m, run.speed, run.usedFrac)).toBe('landed');
    }
  });

  it('the engine can lift the lander on every mission', () => {
    for (const m of MISSIONS) expect(netForce(m, true)).toBeGreaterThan(0);
  });
});

describe('the star targets shown in flight', () => {
  const JUST = 1e-6;

  it('shows a speed as what the touchdown would score, also exactly at the limits', () => {
    for (const m of MISSIONS) {
      expect(speedLook(m, 0)).toBe('gentle');
      expect(speedLook(m, GENTLE_SPEED)).toBe('gentle');
      expect(speedLook(m, GENTLE_SPEED + JUST)).toBe('safe');
      expect(speedLook(m, m.safeSpeed)).toBe('safe');
      expect(speedLook(m, m.safeSpeed + JUST)).toBe('fast');
      for (const speed of [0, GENTLE_SPEED, GENTLE_SPEED + JUST, m.safeSpeed, m.safeSpeed + JUST]) {
        const stars = starsForFlight(m, judge(m, speed, 0), speed, 1);
        expect(speedLook(m, speed)).toBe(['fast', 'safe', 'gentle'][stars]);
      }
    }
  });

  it('keeps the tank star lit exactly as long as a gentle landing would get the third star', () => {
    for (const m of MISSIONS) {
      for (const used of [0, m.par - JUST, m.par, m.par + JUST, 1]) {
        const third = starsForFlight(m, judge(m, 0.5, used), 0.5, used) === 3;
        expect(tankStar(m, 1, used)).toBe(third ? 'lit' : 'out');
      }
    }
  });

  it('promises no star for a gentle speed once the budget is broken', () => {
    for (const m of MISSIONS) {
      expect(speedStar(m, GENTLE_SPEED, 0)).toBe(true);
      expect(speedStar(m, GENTLE_SPEED + JUST, 0)).toBe(false);
      if (m.fuelLimit === undefined) continue;
      expect(speedStar(m, GENTLE_SPEED, m.fuelLimit)).toBe(true);
      expect(speedStar(m, GENTLE_SPEED, m.fuelLimit + JUST)).toBe(false);
    }
  });

  it('has no tank star before the child has a star on the mission', () => {
    for (const m of MISSIONS) expect(tankStar(m, 0, 0)).toBe('none');
  });

  it('keeps the star at least an eighth of the tank above the budget line', () => {
    for (const m of MISSIONS) {
      if (m.fuelLimit === undefined) continue;
      expect(m.fuelLimit - m.par).toBeGreaterThanOrEqual(1 / 8);
      expect(overBudget(m, m.fuelLimit)).toBe(false);
      expect(overBudget(m, m.fuelLimit + JUST)).toBe(true);
    }
  });
});

describe('fractions', () => {
  it('prints lowest terms', () => {
    expect(fracText(4, 8)).toBe('1/2');
    expect(fracText(6, 8)).toBe('3/4');
    expect(fracText(3, 8)).toBe('3/8');
    expect(fracText(0, 8)).toBe('0');
    expect(fracText(8, 8)).toBe('1');
  });

  it('rounds to the nearest eighth', () => {
    expect(nearestFraction(0.38)).toBe('3/8');
    expect(nearestFraction(0.5)).toBe('1/2');
    expect(nearestFraction(0.97)).toBe('1');
  });
});

import { describe, expect, it } from 'vitest';
import { fracText, nearestFraction } from '../src/games/lander/fractions';
import { MISSIONS } from '../src/games/lander/missions';
import { autopilot, initialState, judge, netForce, step, weight } from '../src/games/lander/physics';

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

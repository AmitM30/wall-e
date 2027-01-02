import { describe, expect, it } from 'vitest';
import { fracText, nearestFraction } from '../src/games/lander/fractions';
import { CATALOG } from '../src/core/catalog';
import { MISSIONS, missionKey } from '../src/games/lander/missions';
import {
  KEY_RATE,
  autopilot,
  fuelUsedFrac,
  gentleSpeed,
  initialState,
  isStuck,
  judge,
  leverByKey,
  leverLevel,
  leverToward,
  matchLevel,
  netForce,
  overBudget,
  speedLook,
  speedStar,
  starsForFlight,
  step,
  tankStar,
  weight,
  type Mission,
} from '../src/games/lander/physics';

/**
 * A pilot who brakes in good time, with engine to spare, and then lets go and holds again.
 * With a lever they correct it all the way down, and a late start is the lever left at nothing.
 * `shift` starts the first burn that many seconds late, or early when negative.
 */
function sensible(m: Mission, shift: number) {
  const aim = 0.7 * gentleSpeed(m);
  const spare = 0.5 * (m.thrust / m.mass - m.g);
  const tooFast = (h: number, falling: number) => falling > Math.sqrt(aim * aim + 2 * spare * Math.max(0, h));
  let s = initialState(m);
  let since: number | null = null;
  let burn = false;
  while (!s.landed && s.t < 120) {
    if (m.lever) {
      s = step(s, s.t < shift ? 0 : leverToward(m, -s.v, aim), m);
      continue;
    }
    const early = Math.max(0, -shift);
    const falling = -s.v;
    if (since === null && tooFast(s.h - falling * early, falling + m.g * early)) since = s.t;
    if (since !== null && s.t >= since + Math.max(0, shift)) {
      // An early start burns on until it is no faster than it should be.
      if (tooFast(s.h, falling) || (shift < 0 && s.t < since - shift)) burn = true;
      else if (falling < 0.8 * Math.sqrt(aim * aim + 2 * spare * s.h)) burn = false;
    }
    s = step(s, burn ? 1 : 0, m);
  }
  return { speed: Math.abs(s.v), usedFrac: fuelUsedFrac(m, s) };
}

describe('lander physics', () => {
  const m1 = MISSIONS[0];

  it('free fall matches v = g t and h = h0 - g t^2 / 2', () => {
    let s = initialState(m1);
    for (let i = 0; i < 240; i++) s = step(s, 0, m1); // 2 seconds
    expect(s.v).toBeCloseTo(-m1.g * 2, 1);
    expect(s.h).toBeCloseTo(m1.h0 - 0.5 * m1.g * 4, 0);
    expect(s.fuel).toBe(m1.tank);
  });

  it('net force is thrust minus weight', () => {
    expect(weight(m1)).toBeCloseTo(1620);
    expect(netForce(m1, 1)).toBeCloseTo(2380);
    expect(netForce(m1, 0.5)).toBeCloseTo(380);
    expect(netForce(m1, 0)).toBeCloseTo(-1620);
  });

  it('burning uses fuel and an empty tank gives no thrust', () => {
    let s = initialState({ ...m1, tank: 0.5 });
    for (let i = 0; i < 120; i++) s = step(s, 1, { ...m1, tank: 0.5 });
    expect(s.fuel).toBe(0);
    expect(s.burning).toBe(false);
  });

  it('pushes and burns fuel in proportion to the engine level', () => {
    let s = initialState(m1);
    for (let i = 0; i < 240; i++) s = step(s, 0.5, m1); // 2 seconds
    expect(s.v).toBeCloseTo((0.5 * m1.thrust / m1.mass - m1.g) * 2, 6);
    expect(s.fuel).toBeCloseTo(m1.tank - 1, 6);
  });

  it('holds its speed when the push is as long as the pull', () => {
    let s = { ...initialState(m1), v: -1 };
    for (let i = 0; i < 240; i++) s = step(s, weight(m1) / m1.thrust, m1);
    expect(s.v).toBeCloseTo(-1, 9);
  });

  it('a lander that never burns crashes', () => {
    let s = initialState(m1);
    while (!s.landed) s = step(s, 0, m1);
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

  it('has the missions in the order of the catalogue', () => {
    expect(MISSIONS.map(missionKey)).toEqual(CATALOG.find((g) => g.id === 'lander')!.levels.map((l) => l.key));
  });

  it('leaves room for a child: a start 0.3 seconds early or late still lands safely', () => {
    for (const m of MISSIONS) {
      for (const shift of [-0.3, 0, 0.3]) {
        const run = sensible(m, shift);
        expect(judge(m, run.speed, run.usedFrac), `mission ${m.id}, ${shift} s: ${run.speed} m/s, ${run.usedFrac}`).toBe('landed');
      }
    }
  });

  it('the engine can lift the lander on every mission', () => {
    for (const m of MISSIONS) expect(netForce(m, 1)).toBeGreaterThan(0);
  });
});

/**
 * Flights of the five first missions, recorded when the engine was only on or off: after 2 and 6
 * seconds and at the end, [height, speed, fuel]. "autopilot" is [speed, fuel used, time].
 */
const RECORDED: Record<number, Record<string, unknown>> = {"1":{"never":[730,[[26.74649999999999,-3.24000000000001,12],[0.7995000000001553,-9.719999999999967,12],[0,-9.854999999999972,12]]],"always":[2214,[[33.6,0,10.000000000000114],[33.6,0,6.000000000000128],[0,-10.435499999999994,0]]],"pulses":[2561,[[27.254833333333327,-1.2400000000000084,11.500000000000028],[22.83283333333328,-1.7200000000000175,10.000000000000114],[0,-2.573500000000083,4.000000000000028]]],"late":[794,[[26.74649999999999,-3.24000000000001,12],[2.95227777777798,-5.58666666666654,10.966666666666725],[0,-4.118999999999854,10.350000000000094]]],"autopilot":[0.9904999999998823,0.23333333333332007,7.525000000000164]},"2":{"never":[680,[[44.74650000000008,-9.239999999999991,12],[0,-15.180000000000216,12]]],"always":[2534,[[52.77983333333336,-1.2399999999999916,10.000000000000114],[66.89950000000009,8.280000000000037,6.000000000000128],[0,-14.755500000000158,0]]],"pulses":[996,[[45.254833333333416,-7.239999999999964,11.500000000000028],[16.832833333333763,-7.719999999999857,10.000000000000114],[0,-7.445999999999826,9.00000000000017]]],"late":[735,[[44.74650000000008,-9.239999999999991,12],[1.0122777777773664,-8.686666666666929,10.241666666666767],[0,-8.389166666666938,10.116666666666774]]],"autopilot":[0.9950000000001681,0.37708333333331656,8.083333333333515]},"3":{"never":[843,[[36.74649999999999,-3.24000000000001,10],[10.799500000000126,-9.719999999999967,10],[0,-11.38050000000003,10]]],"always":[2092,[[44.77983333333333,4.759999999999994,8.000000000000114],[44.800000000000004,0,3.999999999999915],[0,-12.042000000000055,0]]],"pulses":[3224,[[37.25483333333331,-1.2400000000000084,9.500000000000028],[32.832833333333234,-1.7200000000000175,8.000000000000114],[0,-3.5240000000001133,0]]],"late":[915,[[36.74649999999999,-3.24000000000001,10],[10.937277777777906,-8.686666666666637,9.741666666666681],[0,-4.819166666666617,8.116666666666774]]],"autopilot":[0.9813333333332552,0.3291666666666617,8.733333333333478]},"4":{"never":[557,[[32.54908333333334,-7.419999999999959,10],[0,-17.220583333333163,10]]],"always":[1790,[[44.599083333333326,4.579999999999985,8.000000000000114],[44.800000000000004,0,3.999999999999915],[0,-18.24083333333315,0]]],"pulses":[786,[[33.311583333333346,-4.41999999999997,9.500000000000028],[6.177250000000289,-10.259999999999874,8.000000000000114],[0,-12.000499999999853,7.950000000000111]]],"late":[579,[[32.54908333333334,-7.419999999999959,10],[0,-11.700749999999953,8.966666666666725]]],"autopilot":[0.9955833333333151,0.4249999999999998,7.141666666666811]},"5":{"never":[843,[[36.74649999999999,-3.24000000000001,14],[10.799500000000126,-9.719999999999967,14],[0,-11.38050000000003,14]]],"always":[2573,[[41.767333333333326,1.7600000000000071,12.000000000000114],[44.800000000000004,0,8.000000000000341],[0,-12.042000000000055,0]]],"pulses":[1228,[[37.06420833333331,-1.990000000000001,13.500000000000028],[24.570333333333323,-4.719999999999983,12.000000000000114],[0,-6.577999999999863,10.000000000000227]]],"late":[874,[[36.74649999999999,-3.24000000000001,14],[10.88561111111124,-9.074166666666615,13.741666666666681],[0,-7.9448333333332695,12.458333333333421]]],"autopilot":[1.017999999999872,0.4696428571428348,10.775000000000029]}};

describe('an engine that is only on or off', () => {
  const pilots: Record<string, (i: number, h: number, h0: number) => boolean> = {
    never: () => false,
    always: () => true,
    pulses: (i) => i % 300 >= 180,
    late: (_i, h, h0) => h < h0 / 3,
  };

  it.each([1, 2, 3, 4, 5])('flies mission %i exactly as before', (id) => {
    const m = MISSIONS.find((k) => k.id === id)!;
    for (const [name, burn] of Object.entries(pilots)) {
      let s = initialState(m);
      let i = 0;
      const at: number[][] = [];
      for (; i < 120 * 40 && !s.landed; i++) {
        s = step(s, burn(i, s.h, m.h0) ? 1 : 0, m);
        if (i === 239 || i === 719) at.push([s.h, s.v, s.fuel]);
      }
      at.push([s.h, s.v, s.fuel]);
      expect([i, at], name).toEqual(RECORDED[id][name]);
    }
    const run = autopilot(m);
    expect([run.speed, run.usedFrac, run.time]).toEqual(RECORDED[id].autopilot);
  });
});

describe('the star targets shown in flight', () => {
  const JUST = 1e-6;

  it('shows a speed as what the touchdown would score, also exactly at the limits', () => {
    for (const m of MISSIONS) {
      expect(speedLook(m, 0)).toBe('gentle');
      expect(speedLook(m, gentleSpeed(m))).toBe('gentle');
      expect(speedLook(m, gentleSpeed(m) + JUST)).toBe('safe');
      expect(speedLook(m, m.safeSpeed)).toBe('safe');
      expect(speedLook(m, m.safeSpeed + JUST)).toBe('fast');
      for (const speed of [0, gentleSpeed(m), gentleSpeed(m) + JUST, m.safeSpeed, m.safeSpeed + JUST]) {
        const stars = starsForFlight(m, judge(m, speed, 0), speed, 1);
        expect(speedLook(m, speed)).toBe(['fast', 'safe', 'gentle'][stars]);
      }
    }
  });

  it('keeps the tank star lit exactly as long as a gentle landing would get the third star', () => {
    for (const m of MISSIONS) {
      for (const used of [0, m.par - JUST, m.par, m.par + JUST, 1]) {
        const third = starsForFlight(m, judge(m, 0.5, used), 0.5, used) === 3;
        expect(gentleSpeed(m)).toBeGreaterThanOrEqual(1);
        expect(tankStar(m, 1, used)).toBe(third ? 'lit' : 'out');
      }
    }
  });

  it('promises no star for a gentle speed once the budget is broken', () => {
    for (const m of MISSIONS) {
      expect(speedStar(m, gentleSpeed(m), 0)).toBe(true);
      expect(speedStar(m, gentleSpeed(m) + JUST, 0)).toBe(false);
      if (m.fuelLimit === undefined) continue;
      expect(speedStar(m, gentleSpeed(m), m.fuelLimit)).toBe(true);
      expect(speedStar(m, gentleSpeed(m), m.fuelLimit + JUST)).toBe(false);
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

describe('the lever', () => {
  const levers = MISSIONS.filter((m) => m.lever);
  /** A flight with the lever put at `at` in half a second, and left there. */
  const leftAt = (m: Mission, at: number) => {
    let s = initialState(m);
    while (!s.landed && s.t < 120) s = step(s, leverLevel(m, Math.min(1, s.t / 0.5) * at), m);
    return { ...s, outcome: s.landed ? judge(m, Math.abs(s.v), fuelUsedFrac(m, s)) : 'crash' };
  };

  it('is on the two missions about push against pull', () => {
    expect(levers.map((m) => [m.id, m.stage])).toEqual([[8, 3], [9, 3]]);
  });

  it('clicks into place where the push is as long as the pull, and only close to it', () => {
    for (const m of levers) {
      const match = matchLevel(m);
      expect(leverLevel(m, match * 0.95)).toBe(match);
      expect(leverLevel(m, match * 1.05)).toBe(match);
      expect(leverLevel(m, match * 0.92)).toBeCloseTo(match * 0.92);
      expect(netForce(m, leverLevel(m, match * 1.05))).toBeCloseTo(0);
      expect([leverLevel(m, -1), leverLevel(m, 2)]).toEqual([0, 1]);
    }
  });

  it('matches at a different place on each, so that the place cannot be learned', () => {
    const [a, b] = levers.map(matchLevel);
    expect(Math.abs(a - b)).toBeGreaterThan(0.09);
  });

  it('lands "Hold steady" when the push is matched and kept', () => {
    const m = levers[0];
    expect(leftAt(m, matchLevel(m)).outcome).toBe('landed');
  });

  it('lands a lever that is left alone only in a narrow band round the match', () => {
    const STEP = 0.002;
    const band = (m: Mission) =>
      Array.from({ length: 501 }, (_, i) => i * STEP).filter((at) => leftAt(m, at).outcome === 'landed');
    const [steady, slow] = levers;
    const landed = band(steady);
    const width = landed.length * STEP;
    expect(landed[landed.length - 1] - landed[0]).toBeCloseTo(width - STEP);
    expect(landed.some((at) => Math.abs(at - matchLevel(steady)) < STEP)).toBe(true);
    // From 0.48 to 0.63 of the lever's travel, with the match at 0.6: about a sixth, and no more.
    expect(width, `${landed[0]} to ${landed[landed.length - 1]}`).toBeLessThan(0.17);
    // Starting too fast, matching only keeps the speed. One place above it brakes just enough,
    // and that is a sliver a fiftieth of the travel wide: first more push than pull, then less.
    expect(leftAt(slow, matchLevel(slow)).outcome).toBe('crash');
    expect(band(slow).length * STEP).toBeLessThan(0.025);
  });

  /** "Hold steady", with a finger that takes `seconds` to drag the lever evenly from nothing to the match. */
  const dragged = (seconds: number) => {
    const m = levers[0];
    let s = initialState(m);
    while (!s.landed) s = step(s, leverLevel(m, Math.min(1, s.t / seconds) * matchLevel(m)), m);
    const speed = Math.abs(s.v);
    return { speed, stars: starsForFlight(m, judge(m, speed, fuelUsedFrac(m, s)), speed, fuelUsedFrac(m, s)) };
  };

  it('lands "Hold steady" after a slow drag, and gently after a quick one', () => {
    for (const seconds of [0.25, 0.8]) expect(dragged(seconds).stars, `${seconds} s`).toBeGreaterThanOrEqual(2);
    for (const seconds of [1.5, 2.5]) expect(dragged(seconds).stars, `${seconds} s`).toBeGreaterThanOrEqual(1);
  });

  it('stops a held key at the match, so that the keyboard lands "Hold steady" every time', () => {
    const m = levers[0];
    for (const fps of [20, 30, 60, 120]) {
      let s = initialState(m);
      let pos = 0;
      let stopped = false;
      for (let frame = 0; !s.landed && s.t < 120; frame++) {
        // Up is held all the way down to the ground.
        if (!stopped) ({ at: pos, stop: stopped } = leverByKey(m, pos, KEY_RATE / fps));
        for (let i = 0; i < 120 / fps; i++) s = step(s, leverLevel(m, pos), m);
      }
      expect(pos).toBe(matchLevel(m));
      expect(judge(m, Math.abs(s.v), fuelUsedFrac(m, s)), `${fps} frames`).toBe('landed');
    }
  });

  it('lets a key that is pressed again move on from the match, both ways', () => {
    const m = levers[0];
    const match = matchLevel(m);
    expect(leverByKey(m, match, 0.1)).toEqual({ at: match + 0.1, stop: false });
    expect(leverByKey(m, match, -0.1)).toEqual({ at: match - 0.1, stop: false });
    expect(leverByKey(m, 0.9, -0.5)).toEqual({ at: match, stop: true });
    expect(leverByKey(m, 0.95, 0.2)).toEqual({ at: 1, stop: false });
  });

  /** The lever at `level` from a standstill high up, for `seconds`. */
  const heldStill = (m: Mission, level: number, seconds: number, h = 10) => {
    let s = { ...initialState(m), v: 0, h };
    for (let i = 0; i < seconds * 120; i++) s = step(s, level, m);
    return s;
  };

  it('knows a lander that hangs or rises high up, after two seconds', () => {
    for (const m of levers) {
      const match = matchLevel(m);
      expect(isStuck(heldStill(m, match, 1.9))).toBe(false);
      expect(isStuck(heldStill(m, match, 2.1))).toBe(true);
      expect(isStuck(heldStill(m, 1, 4))).toBe(true);
      // Near the ground it will do no harm, and with less push than pull it is on its way.
      expect(isStuck(heldStill(m, match, 4, 0.3))).toBe(false);
      expect(isStuck(step(heldStill(m, match, 3), match * 0.8, m))).toBe(false);
      // Coming down steadily is landing.
      let s = initialState(m);
      for (let i = 0; i < 360; i++) s = step(s, match, m);
      expect(isStuck(s)).toBe(false);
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

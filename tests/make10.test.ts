import { describe, expect, it } from 'vitest';
import { expected, pickItem } from '../src/core/elo';
import { applyAttempt, newSkillState } from '../src/core/progress';
import { skillById } from '../src/core/skills';
import { bondItems, makeOptions, possibleOptions } from '../src/games/make10/items';
import { MAKE10_LEVELS, SESSION_LAUNCHES, launchTargets } from '../src/games/make10/levels';
import { tankPlaces } from '../src/games/make10/tank';

const TARGETS = [5, 6, 7, 8, 9, 10];

/** The same numbers in every run, so that no test fails by chance. */
const steady = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('make-10 items', () => {
  it('covers every bond to every target', () => {
    expect(bondItems(5).map((i) => i.have)).toEqual([4, 3, 2, 1]);
    for (const target of TARGETS) {
      expect(bondItems(target), `making ${target}`).toHaveLength(target - 1);
      for (const item of bondItems(target)) {
        expect(item.key).toBe(`make${target}:have${item.have}`);
        expect(item.have + item.need).toBe(target);
      }
    }
  });

  it('rates making 6 to 9 between making 5 and making 10, harder for a bigger gap and a bigger tank', () => {
    const rating = (target: number, need: number) => bondItems(target).find((i) => i.need === need)?.difficulty;
    for (const target of [6, 7, 8, 9]) {
      for (const { need, difficulty, skillId } of bondItems(target)) {
        expect(skillId).toBe('bonds-6-9');
        expect(difficulty).toBeGreaterThan(rating(5, need) ?? 0);
        expect(difficulty).toBeLessThan(rating(10, need) ?? 0);
        expect(difficulty).toBeGreaterThan(rating(target, need - 1) ?? 0);
        if (target > 6) expect(difficulty).toBeGreaterThan(rating(target - 1, need) ?? 0);
      }
    }
  });

  it('lets a child master making 6 to 9 in two clean levels, and not in one', () => {
    let s = newSkillState('kid', 'bonds-6-9');
    // Likely to go well from the start.
    expect(expected(s.theta, bondItems(6)[0].difficulty)).toBeGreaterThan(0.5);
    for (const target of [6, 8]) {
      expect(s.state).not.toBe('mastered');
      // Only the easiest, which move the rating least.
      for (let n = 0; n < SESSION_LAUNCHES; n++) s = applyAttempt(s, bondItems(target)[0].difficulty, true, 1_000_000).next;
    }
    expect(s.state).toBe('mastered');
  });

  it('brings a new child gaps bigger than 3 too, once the two smallest have been', () => {
    const rng = steady();
    const { startTheta } = skillById('bonds-6-9');
    for (const target of [6, 7, 8, 9]) {
      const played = bondItems(target).slice(0, 2).map((i) => i.key);
      const gaps = Array.from({ length: 300 }, () => pickItem(startTheta, bondItems(target), played, rng).need);
      expect(gaps.filter((need) => need > 3).length, `making ${target}`).toBeGreaterThan(60);
    }
  });

  it('always offers three different stacks, one of them right', () => {
    for (const target of TARGETS) {
      for (const item of bondItems(target)) {
        for (let run = 0; run < 50; run++) {
          const options = makeOptions(item);
          expect(options).toHaveLength(3);
          expect(new Set(options).size).toBe(3);
          expect(options).toContain(item.need);
          for (const n of options) {
            expect(n).toBeGreaterThanOrEqual(1);
            expect(n).toBeLessThanOrEqual(9);
          }
        }
      }
    }
  });

  it('offers, over many rounds, exactly the stacks that possibleOptions names', () => {
    const rng = steady();
    for (const item of TARGETS.flatMap(bondItems)) {
      const offered = new Set(Array.from({ length: 200 }, () => makeOptions(item, rng)).flat());
      expect([...offered].sort(), item.key).toEqual([...possibleOptions(item)].sort());
    }
  });

  it('includes a near miss, so the choice is a real one', () => {
    for (const item of TARGETS.flatMap(bondItems)) {
      const options = makeOptions(item);
      expect(options.some((n) => Math.abs(n - item.need) === 1)).toBe(true);
    }
  });
});

describe('the tank', () => {
  it('has exactly as many places as its target, filled from the bottom row up', () => {
    for (const target of TARGETS) {
      const places = tankPlaces(target);
      expect(places, `making ${target}`).toHaveLength(target);
      expect(new Set(places.map((p) => `${p.col},${p.row}`)).size).toBe(target);
      const rows = places.map((p) => p.row);
      expect(rows).toEqual([...rows].sort((a, b) => a - b));
      // No hole: each block stands on the pad or on another block.
      for (const p of places) expect(p.row === 0 || places.some((q) => q.col === p.col && q.row === p.row - 1)).toBe(true);
    }
  });

  it('is one column for 5 and two wide above, with an odd block alone on top', () => {
    const rowSizes = (target: number) => {
      const sizes: number[] = [];
      for (const { row } of tankPlaces(target)) sizes[row] = (sizes[row] ?? 0) + 1;
      return sizes;
    };
    expect(TARGETS.map(rowSizes)).toEqual([[1, 1, 1, 1, 1], [2, 2, 2], [2, 2, 2, 1], [2, 2, 2, 2], [2, 2, 2, 2, 1], [2, 2, 2, 2, 2]]);
  });
});

describe('the rockets of a level', () => {
  it('are all of one size in a level with one target', () => {
    expect(launchTargets(MAKE10_LEVELS['make10:1'])).toEqual([5, 5, 5, 5, 5, 5]);
    expect(launchTargets(MAKE10_LEVELS['make10:5'])).toEqual(Array(SESSION_LAUNCHES).fill(10));
  });

  it('are three of each size in a level with two, never three of one size in a row', () => {
    for (const key of ['make10:6', 'make10:7']) {
      const { targets } = MAKE10_LEVELS[key];
      const orders = new Set<string>();
      const rng = steady();
      for (let run = 0; run < 300; run++) {
        const order = launchTargets(MAKE10_LEVELS[key], rng);
        expect([...order].sort()).toEqual([...targets, ...targets, ...targets].sort());
        order.forEach((t, i) => expect(i >= 2 && t === order[i - 1] && t === order[i - 2], order.join()).toBe(false));
        orders.add(order.join());
      }
      // Every order that keeps the rule turns up, so a child cannot learn one by heart.
      expect(orders.size).toBe(14);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { gameById } from '../src/core/catalog';
import { pickItem } from '../src/core/elo';
import { applyAttempt, newSkillState } from '../src/core/progress';
import { skillById } from '../src/core/skills';
import { makeOptions, possibleOptions, type RoundItem } from '../src/games/make10/items';
import { SESSION_LAUNCHES, TAKE_LEVELS, launchTargets, levelPlan, smallestFirst } from '../src/games/make10/levels';
import { countGoneLines, heavyLines, takeLines } from '../src/games/make10/lines';
import { lineGroups } from '../src/games/allLines';
import { takeItems } from '../src/games/make10/takeItems';

const SIZES = [5, 6, 7, 8, 9, 10];
const ITEMS = SIZES.flatMap(takeItems);

/** The same numbers in every run, so that no test fails by chance. */
const steady = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('take-away items', () => {
  it('take 1 or more out of a tank of 5 to 10, and always leave something', () => {
    for (const target of SIZES) {
      const items = takeItems(target);
      expect(items.map((i) => i.need)).toEqual(Array.from({ length: target - 1 }, (_, i) => i + 1));
      for (const i of items) {
        expect(i.key).toBe(`take${target}:keep${target - i.need}`);
        expect(i.skillId).toBe('take-away-10');
      }
    }
  });

  it('are harder for a bigger tank and a bigger part', () => {
    const rating = (target: number, need: number) => takeItems(target)[need - 1]?.difficulty;
    for (const { target, need, difficulty } of ITEMS) {
      if (need > 1) expect(difficulty).toBeGreaterThan(rating(target, need - 1));
      if (target > 5 && need < target - 1) expect(difficulty).toBeGreaterThan(rating(target - 1, need));
    }
  });

  it('offer three different crates, with exactly one right and none that empties the tank', () => {
    const rng = steady();
    for (const item of ITEMS) {
      const offered = new Set<number>();
      for (let run = 0; run < 200; run++) {
        const options = makeOptions(item, rng);
        expect(new Set(options).size).toBe(3);
        expect(options.filter((n) => n === item.need)).toHaveLength(1);
        // One that is one block out, so the choice is a real one.
        expect(options.some((n) => Math.abs(n - item.need) === 1)).toBe(true);
        for (const n of options) {
          expect(n).toBeGreaterThanOrEqual(1);
          expect(n).toBeLessThan(item.target);
          offered.add(n);
        }
      }
      expect([...offered].sort(), item.key).toEqual([...possibleOptions(item)].sort());
    }
  });
});

describe('the take-away level', () => {
  it('comes after the filling levels on the path, and has one rocket of each size', () => {
    expect(gameById('make10').levels.at(-2)).toMatchObject({ key: 'make10:8', name: 'Take away' });
    const plan = levelPlan('make10:8');
    expect(plan.take).toBe(true);
    expect(plan.items).toEqual(ITEMS);
    expect(levelPlan('make10:5').take).toBe(false);
    for (let run = 0; run < 50; run++) expect(launchTargets(TAKE_LEVELS['make10:8']).sort((a, b) => a - b)).toEqual(SIZES);
    expect(skillById('take-away-10').prereqs).toEqual(['bonds-10']);
  });

  it('can put the smallest tank first, and keeps every rocket', () => {
    expect(smallestFirst([8, 10, 5, 7, 9, 6])).toEqual([5, 8, 10, 7, 9, 6]);
    expect(smallestFirst([5, 6, 7])).toEqual([5, 6, 7]);
  });

  it('brings every size and every part up to 5 or more in first plays, and 10 - 3 = 7 is not rare', () => {
    const rng = steady();
    const plays = 20_000;
    const parts: Record<number, number> = {};
    const sizes: Record<number, number> = {};
    let tenLessThree = 0;
    let tens = 0;
    for (let play = 0; play < plays; play++) {
      // A new child, who gets every rocket right.
      let s = newSkillState('kid', 'take-away-10');
      const played: RoundItem[] = [];
      for (const target of launchTargets(TAKE_LEVELS['make10:8'], rng)) {
        const item = pickItem(s.theta, takeItems(target), [], rng);
        played.push(item);
        s = applyAttempt(s, item.difficulty, true, 1_000_000).next;
      }
      expect(new Set(played.map((i) => i.key)).size).toBe(SESSION_LAUNCHES);
      for (const n of new Set(played.map((i) => i.need))) parts[n] = (parts[n] ?? 0) + 1;
      for (const t of new Set(played.map((i) => i.target))) sizes[t] = (sizes[t] ?? 0) + 1;
      for (const i of played) {
        if (i.target !== 10) continue;
        tens++;
        if (i.need === 3) tenLessThree++;
      }
    }
    for (const size of SIZES) expect(sizes[size] / plays, `a tank of ${size}`).toBe(1);
    for (const n of [1, 2, 3, 4, 5]) expect(parts[n] / plays, `part ${n}`).toBeGreaterThan(0.45);
    // One play in eight at the least: a tank of 10 comes in each, with nine parts to choose from.
    expect(tenLessThree / tens).toBeGreaterThan(0.12);
  });

  it('can be mastered in two clean plays, and not in one', () => {
    const rng = steady(7);
    let s = newSkillState('kid', 'take-away-10');
    for (let play = 0; play < 2; play++) {
      expect(s.state).not.toBe('mastered');
      for (const target of launchTargets(TAKE_LEVELS['make10:8'], rng)) {
        s = applyAttempt(s, pickItem(s.theta, takeItems(target), [], rng).difficulty, true, 1_000_000).next;
      }
    }
    expect(s.state).toBe('mastered');
  });
});

describe('what a take-away round says', () => {
  const item = takeItems(10)[2];

  it('says what is wrong with the rocket the first time, and how many may stay', () => {
    const words = (lines: { text: string }[]) => lines.map((l) => l.text).join(' ');
    expect(words(heavyLines(item, true))).toBe('Too heavy! Keep 7.');
    expect(words(heavyLines(item, false))).toBe('Keep 7.');
    expect(words(takeLines(item, 3))).toBe('10 take away 3 leaves 7.');
    expect(words(takeLines(item, 4))).toBe('10 take away 4 leaves 6. Not enough left.');
    expect(words(takeLines(item, 2))).toBe('10 take away 2 leaves 8. Too many left.');
    expect(words(countGoneLines(3))).toBe('Count what has to go. 1. 2. 3.');
  });

  it('has every line of every crate in the list to record', () => {
    const listed = new Map(lineGroups().flatMap((g) => g.lines).map((l) => [l.key, l.text]));
    for (const i of ITEMS) {
      const said = [...heavyLines(i, true), ...countGoneLines(i.need), ...possibleOptions(i).flatMap((n) => takeLines(i, n))];
      for (const line of said) expect(listed.get(line.key), line.key).toBe(line.text);
    }
  });
});

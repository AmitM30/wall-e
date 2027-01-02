import { describe, expect, it } from 'vitest';
import { updateTheta } from '../src/core/elo';
import { askLines, lookLines, patternLines, stackLines } from '../src/games/patternpath/lines';
import { noteOf } from '../src/games/patternpath/notes';
import {
  PATTERN_LEVELS,
  TALLEST,
  TURNS,
  makeTurn,
  roadOf,
  turnGroups,
  wholeRoad,
  type Turn,
} from '../src/games/patternpath/levels';
import { KINDS, period, solve, step, type Cell, type Road } from '../src/games/patternpath/pattern';

const [A, B, C] = KINDS;
const levels = Object.entries(PATTERN_LEVELS);

/** The same run of random numbers every time. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
}

/** A level as the scene plays it, by a child whose rating moves with each first try. */
function play(key: string, rng: () => number, theta = 900, right = () => true): Turn[] {
  const level = PATTERN_LEVELS[key];
  const turns: Turn[] = [];
  turnGroups(level, rng).forEach((group, i) => {
    const turn = makeTurn(level, group, theta, turns.map((t) => t.item.key), i === 0, rng);
    theta = updateTheta(theta, turn.item.difficulty, right(), 32);
    turns.push(turn);
  });
  return turns;
}

describe('the part that repeats', () => {
  it('finds the block at the end of a road', () => {
    expect(solve([A, B, A, B, A, null])).toBe(B);
    expect(solve([A, B, B, A, B, B, A, null])).toBe(B);
    expect(solve([A, A, B, A, A, null])).toBe(B);
    expect(solve([A, B, C, A, B, C, A, null])).toBe(B);
  });

  it('finds a block that is missing in the middle', () => {
    expect(solve([A, B, null, B, A, B])).toBe(A);
    expect(solve([A, null, B, A, A, B, A])).toBe(A);
  });

  it('takes the shortest part', () => {
    expect(period([A, B, A, B, null, B])).toBe(2);
    expect(period([A, B, B, A, B, B, null])).toBe(3);
  });

  it('does not guess', () => {
    // Nothing comes twice.
    expect(solve([A, B, C, null])).toBeNull();
    // Nothing tells what stands there.
    expect(solve([A, B, null, A, B])).toBeNull();
    expect(solve([A, B, A, B])).toBeNull();
  });

  it('finds how stacks grow and shrink', () => {
    expect(step([1, 2, 3, null])).toBe(1);
    expect(solve([1, 2, 3, null])).toBe(4);
    expect(solve([2, 4, 6, null])).toBe(8);
    expect(solve([4, 3, 2, null])).toBe(1);
    expect(solve([1, null, 3, 4])).toBe(2);
    expect(solve([1, 2, 4, null])).toBeNull();
    expect(solve([3, 2, 1, null])).toBeNull();
  });
});

describe('the levels', () => {
  it('are five, each of six turns', () => {
    expect(levels.map(([key]) => key)).toEqual([1, 2, 3, 4, 5].map((n) => `pattern-path:${n}`));
    for (const [, level] of levels) expect(level.groups).toHaveLength(TURNS);
  });

  it('have roads of at most nine places, that a child can work out from what is shown', () => {
    for (const [, level] of levels) {
      for (const item of level.items) {
        expect(item.length, item.key).toBeLessThanOrEqual(9);
        const road = roadOf(item, KINDS);
        expect(road.filter((c) => c === null)).toHaveLength(1);
        expect(solve(road), item.key).toBe(wholeRoad(item, KINDS)[item.gap]);
      }
      expect(new Set(level.items.map((i) => i.key)).size).toBe(level.items.length);
      for (const group of level.groups) expect(level.items.filter((i) => i.group === group).length).toBeGreaterThan(1);
    }
  });

  it('put the gap at the end, and on level 4 anywhere but at an end', () => {
    for (const [key, level] of levels) {
      for (const item of level.items) {
        if (key !== 'pattern-path:4') expect(item.gap, item.key).toBe(item.length - 1);
        else expect(item.gap > 0 && item.gap < item.length - 1, item.key).toBe(true);
      }
    }
    // The gap comes in many places, not always the same one.
    expect(new Set(PATTERN_LEVELS['pattern-path:4'].items.map((i) => i.gap)).size).toBeGreaterThan(4);
  });

  it('on level 4 show the part that repeats in full at least once', () => {
    for (const item of PATTERN_LEVELS['pattern-path:4'].items) {
      const road = roadOf(item, KINDS);
      const part = period(road);
      const whole = road.some((_, i) => i + part <= road.length && road.slice(i, i + part).every((c) => c !== null));
      expect(whole, item.key).toBe(true);
    }
  });

  it('mix ABB and AAB on level 2, and keep stacks to nine', () => {
    expect([...PATTERN_LEVELS['pattern-path:2'].groups].sort()).toEqual(['AAB', 'AAB', 'AAB', 'ABB', 'ABB', 'ABB']);
    for (const item of PATTERN_LEVELS['pattern-path:5'].items) {
      for (const n of wholeRoad(item, KINDS)) {
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(TALLEST);
      }
    }
  });
});

describe('a turn', () => {
  const many = levels.flatMap(([key]) => Array.from({ length: 300 }, (_, i) => play(key, seeded(i + 1))));

  it('offers three different pieces, of which exactly one fits', () => {
    for (const turn of many.flat()) {
      expect(new Set(turn.options).size).toBe(3);
      expect(turn.options.filter((o) => o === solve(turn.road))).toEqual([turn.answer]);
      for (const o of turn.options) if (typeof o === 'number') expect(o >= 1 && o <= TALLEST).toBe(true);
    }
  });

  it('takes its wrong kinds from the road, as far as there are any', () => {
    for (const { road, options, answer } of many.flat()) {
      if (typeof answer === 'number') continue;
      const onRoad = new Set(road.filter((c) => c !== null && c !== answer));
      for (const kind of onRoad) expect(options).toContain(kind);
    }
  });

  it('changes which kinds make the pattern', () => {
    for (const kind of KINDS) {
      expect(many.flat().filter((t) => t.kinds[0] === kind).length).toBeGreaterThan(many.flat().length / 6);
    }
  });

  it('is never the same road twice in a row', () => {
    for (const turns of many) {
      turns.slice(1).forEach((turn, i) => expect(turn.item.key).not.toBe(turns[i].item.key));
    }
  });

  it('begins each level with an easy road', () => {
    expect(play('pattern-path:1', seeded(3))[0].road).toHaveLength(5);
    expect(play('pattern-path:5', seeded(3))[0].road).toEqual([1, 2, 3, null]);
  });

  it('brings every road of a level, also at a low and a high rating', () => {
    for (const [key, level] of levels) {
      for (const theta of [850, 950, 1100]) {
        const rng = seeded(theta);
        const count = new Map(level.items.map((i) => [i.key, 0]));
        for (let n = 0; n < 400; n++) {
          for (const t of play(key, rng, theta, () => rng() < 0.8)) count.set(t.item.key, count.get(t.item.key)! + 1);
        }
        for (const item of level.items) {
          // A quarter of an even share of its group's turns, or more.
          const group = level.items.filter((i) => i.group === item.group).length;
          const turns = level.groups.filter((g) => g === item.group).length * 400;
          expect(count.get(item.key)!, `${item.key} at ${theta}`).toBeGreaterThan(turns / group / 4);
        }
      }
    }
  });
});

describe('no trick wins', () => {
  type Trick = (turn: Turn, rng: () => number) => Cell | undefined;
  const gapOf = (t: Turn) => t.item.gap;
  const most = (road: Road, options: Cell[]) =>
    [...options].sort((a, b) => road.filter((c) => c === b).length - road.filter((c) => c === a).length)[0];
  const height = (options: Cell[], at: number) =>
    typeof options[0] === 'number' ? [...(options as number[])].sort((a, b) => a - b)[at] : undefined;
  const tricks: Record<string, Trick> = {
    'the left one': (t) => t.options[0],
    'the middle one': (t) => t.options[1],
    'the right one': (t) => t.options[2],
    'the one beside the gap': (t) => t.road[gapOf(t) - 1] as Cell,
    'the first one of the road': (t) => t.road[0] as Cell,
    // Not the one there is least of: with the gap at the end, the next block is by its nature one
    // of those, and to count them is to look at the pattern.
    'the one there is most of': (t) => most(t.road, t.options),
    'the smallest': (t) => height(t.options, 0),
    'the tallest': (t) => height(t.options, 2),
    'the middle size': (t) => height(t.options, 1),
    'any one': (t, rng) => t.options[Math.floor(rng() * 3)],
  };

  /** The share of levels in which a trick alone would open the next one (five of six right at once). */
  function wins(key: string, trick: Trick): number {
    const rng = seeded(11);
    let won = 0;
    for (let n = 0; n < 1000; n++) {
      const right = play(key, rng).filter((t) => trick(t, rng) === t.answer).length;
      if (right >= TURNS - 1) won += 1;
    }
    return won / 1000;
  }

  it.each(levels.map(([key]) => key))('%s is not opened by a move that does not look at the pattern', (key) => {
    for (const [name, trick] of Object.entries(tricks)) {
      expect(wins(key, trick), name).toBeLessThan(0.1);
    }
  });
});

describe('what Pattern Path says', () => {
  const words = (lines: { text: string }[]) => lines.map((l) => l.text).join(' ');

  it('asks what comes next, or what is missing', () => {
    expect(words(askLines(true, true))).toBe('This road makes a pattern. What comes next?');
    expect(words(askLines(false, false))).toBe('What is missing?');
  });

  it('helps with whichever way there is to look', () => {
    expect(words(lookLines())).toBe('Look for the part that comes again.');
    expect(words(stackLines(2))).toBe('The stacks get taller. Count the blocks in each stack.');
    expect(words(stackLines(-1))).toBe('The stacks get shorter. Count the blocks in each stack.');
  });

  it('lists every line it says itself', () => {
    const said = [askLines(true, true), askLines(false, true), lookLines(), stackLines(1), stackLines(-1)].flat();
    expect([...new Set(said.map((l) => l.key))].sort()).toEqual(patternLines().lines.map((l) => l.key).sort());
  });

  it('gives every kind of block its own note, and a taller stack a higher one', () => {
    expect(new Set(KINDS.map(noteOf)).size).toBe(KINDS.length);
    for (let n = 2; n <= TALLEST; n++) expect(noteOf(n)).toBeGreaterThan(noteOf(n - 1));
  });
});

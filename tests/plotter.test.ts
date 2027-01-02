import { describe, expect, it } from 'vitest';
import { PALETTE } from '../src/core/avatars';
import { gameById } from '../src/core/catalog';
import {
  PLOTTER_LEVELS,
  SMALL_SIZE,
  catchesSwap,
  doubled,
  judge,
  line,
  moveWords,
  nextPlace,
  plotterStars,
  point,
  same,
  squares,
  type Cell,
  type Step,
} from '../src/games/plotter/levels';
import { POINT_ART, QUARTER_ART, SLIDE_ART, SMALL_ART } from '../src/games/plotter/pictures';
import { START_LINES } from '../src/games/plotter/lines';

const LEVELS = Object.entries(PLOTTER_LEVELS);
const every = LEVELS.flatMap(([key, level]) => level.pictures.map((picture) => ({ key, level, picture, id: `${key} ${picture.name}` })));
const blocksOf = (steps: Step[]) => steps.flatMap((s) => s.blocks);
const keyOf = (c: Cell) => `${c.x},${c.y}`;

describe('the levels', () => {
  it('are the five of the catalogue, each with three pictures and a line to start with', () => {
    const keys = gameById('pixel-plotter').levels.map((l) => l.key);
    expect(Object.keys(PLOTTER_LEVELS)).toEqual(keys);
    expect(Object.keys(START_LINES)).toEqual(keys);
    for (const [key, level] of LEVELS) expect(level.pictures, key).toHaveLength(3);
  });

  it('teach one kind of thing each, on the grid the spec says', () => {
    expect(LEVELS.map(([, l]) => [l.kind, l.low, l.low + l.size - 1])).toEqual([
      ['point', 0, 10],
      ['run', 0, 10],
      ['point', -5, 5],
      ['double', 0, 11],
      ['slide', 0, 10],
    ]);
    expect(LEVELS.map(([, l]) => l.skillId)).toEqual(['coordinates', 'coordinates', 'coordinates-negative', 'scaling', 'translation']);
  });

  it('ask about ten things for each picture', () => {
    for (const { id, picture } of every) {
      expect(picture.steps.length, id).toBeGreaterThanOrEqual(8);
      expect(picture.steps.length, id).toBeLessThanOrEqual(15);
    }
  });

  it('put every block on the grid, each square once, in a colour there is: so every picture can be finished', () => {
    for (const { id, level, picture } of every) {
      const blocks = blocksOf(picture.steps);
      expect(new Set(blocks.map(keyOf)).size, id).toBe(blocks.length);
      for (const b of [...blocks, ...picture.steps.flatMap((s) => (s.old ? [{ ...s.old, colour: s.colour }] : []))]) {
        expect(PALETTE[b.colour], id).toBeDefined();
        for (const v of [b.x, b.y]) {
          expect(v, id).toBeGreaterThanOrEqual(level.low);
          expect(v, id).toBeLessThan(level.low + level.size);
        }
      }
    }
  });

  it('can be finished by answering each step as asked', () => {
    for (const { id, level, picture } of every) {
      const filled: Step['blocks'] = [];
      for (const step of picture.steps) {
        const answer = judge(level.kind, step, step.from, step.to, step.colour, filled);
        expect(answer.verdict, id).toBe('right');
        filled.push(...answer.blocks);
      }
      expect(filled.map(keyOf).sort(), id).toEqual(blocksOf(picture.steps).map(keyOf).sort());
    }
  });

  it('make a swap of across and up show: a third of the points or more land on a square that stays empty', () => {
    for (const { id, level, picture } of every.filter((e) => e.level.kind === 'point' || e.level.kind === 'run')) {
      const ends = picture.steps.flatMap((s) => (level.kind === 'run' ? [s.from, s.to] : [s.from]));
      const blocks = blocksOf(picture.steps);
      expect(ends.filter((c) => catchesSwap(c, blocks)).length, id).toBeGreaterThanOrEqual(Math.ceil(ends.length / 3));
    }
    // And from the very first point of the first level.
    const first = PLOTTER_LEVELS['pixel-plotter:1'].pictures[0];
    expect(catchesSwap(first.steps[0].from, blocksOf(first.steps))).toBe(true);
  });

  it('keep what gives a picture away for last', () => {
    for (const art of [...POINT_ART, ...QUARTER_ART]) {
      const picture = every.find((e) => e.picture.name === art.name)!.picture;
      const telling = new Set(squares(art, POINT_ART.includes(art) ? 0 : -5).filter((c) => c.telling).map(keyOf));
      expect(telling.size, art.name).toBeGreaterThan(0);
      const asked = picture.steps.map((s) => telling.has(keyOf(s.from)));
      // All of it after all of the rest.
      expect(asked, art.name).toEqual([...asked].sort((a, b) => Number(a) - Number(b)));
    }
  });

  it('level 2: every run is a row or a column, and both come, mixed', () => {
    for (const picture of PLOTTER_LEVELS['pixel-plotter:2'].pictures) {
      const rows = picture.steps.filter((s) => s.from.y === s.to.y).length;
      const columns = picture.steps.filter((s) => s.from.x === s.to.x).length;
      expect(rows + columns, picture.name).toBe(picture.steps.length);
      expect(rows, picture.name).toBeGreaterThanOrEqual(3);
      expect(columns, picture.name).toBeGreaterThanOrEqual(3);
      for (const s of picture.steps) expect(s.blocks.length, picture.name).toBeGreaterThanOrEqual(2);
    }
  });

  it('level 3: at least two points of every picture in each quarter', () => {
    for (const picture of PLOTTER_LEVELS['pixel-plotter:3'].pictures) {
      for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        const here = picture.steps.filter((s) => s.from.x * x > 0 && s.from.y * y > 0);
        expect(here.length, `${picture.name}, quarter ${x} ${y}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('level 4: each block of the small picture becomes 2 by 2', () => {
    PLOTTER_LEVELS['pixel-plotter:4'].pictures.forEach((picture, i) => {
      const small = squares(SMALL_ART[i]);
      expect(SMALL_ART[i].art).toHaveLength(SMALL_SIZE);
      for (const row of SMALL_ART[i].art) expect(row).toHaveLength(SMALL_SIZE);
      expect(picture.steps.map((s) => keyOf(s.small!)).sort()).toEqual(small.map(keyOf).sort());
      for (const s of picture.steps) expect(s.blocks.map(keyOf)).toEqual(doubled(s.small!).map(keyOf));
    });
    expect(doubled({ x: 2, y: 1 }).map(keyOf)).toEqual(['4,2', '5,2', '4,3', '5,3']);
  });

  it('level 5: every block moves the same way, and no new block lands on an old one', () => {
    PLOTTER_LEVELS['pixel-plotter:5'].pictures.forEach((picture, i) => {
      expect(picture.move).toEqual(SLIDE_ART[i].move);
      picture.steps.forEach((s, n) => {
        expect(s.old!.n).toBe(n + 1);
        expect({ x: s.from.x - s.old!.x, y: s.from.y - s.old!.y }).toEqual(picture.move);
        expect(picture.steps.some((t) => same(t.old!, s.from)), picture.name).toBe(false);
      });
    });
    expect(PLOTTER_LEVELS['pixel-plotter:5'].pictures[0].move).toEqual({ x: 3, y: 2 });
  });

  it('level 5: no one place to tap wins twice, and the move of one picture is not the next one', () => {
    const moves = SLIDE_ART.map((a) => keyOf(a.move));
    expect(new Set(moves).size).toBe(moves.length);
    for (const picture of PLOTTER_LEVELS['pixel-plotter:5'].pictures) {
      expect(new Set(picture.steps.map((s) => keyOf(s.from))).size).toBe(picture.steps.length);
    }
  });
});

describe('judging a finger', () => {
  const step = (from: Cell, to: Cell = from): Step => ({ from, to, colour: 'r', blocks: line(from, to).map((c) => ({ ...c, colour: 'r' })) });

  it('a point: where the finger lets go, and the swapped square is wrong', () => {
    const s = step({ x: 3, y: 4 });
    expect(judge('point', s, { x: 0, y: 0 }, { x: 3, y: 4 }).verdict).toBe('right');
    expect(judge('point', s, { x: 3, y: 4 }, { x: 4, y: 3 })).toEqual({ verdict: 'wrong', blocks: [{ x: 4, y: 3, colour: 'r' }] });
    expect(judge('point', s, { x: 3, y: 4 }, { x: 3, y: 5 }).verdict).toBe('wrong');
  });

  it('a run: both ends, either way round; a tap costs nothing; a wrong end is wrong', () => {
    const s = step({ x: 2, y: 3 }, { x: 6, y: 3 });
    expect(judge('run', s, { x: 2, y: 3 }, { x: 6, y: 3 }).blocks).toHaveLength(5);
    expect(judge('run', s, { x: 6, y: 3 }, { x: 2, y: 3 }).verdict).toBe('right');
    expect(judge('run', s, { x: 2, y: 3 }, { x: 2, y: 3 }).verdict).toBe('nothing');
    expect(judge('run', s, { x: 2, y: 3 }, { x: 5, y: 3 }).verdict).toBe('wrong');
    // Not in a line: only the two squares are shown.
    expect(judge('run', s, { x: 3, y: 2 }, { x: 3, y: 6 }).verdict).toBe('wrong');
    expect(judge('run', s, { x: 2, y: 3 }, { x: 6, y: 4 }).blocks).toHaveLength(2);
  });

  it('twice the size: a drag across all four, or one square at a time, in the small block\'s colour', () => {
    const blocks = doubled({ x: 1, y: 2 }).map((c) => ({ ...c, colour: 'y' }));
    const s: Step = { blocks, from: blocks[0], to: blocks[3], colour: 'y', small: { x: 1, y: 2 } };
    expect(judge('double', s, { x: 2, y: 4 }, { x: 3, y: 5 }).verdict).toBe('right');
    expect(judge('double', s, { x: 3, y: 4 }, { x: 2, y: 5 }).verdict).toBe('right');
    const one = judge('double', s, { x: 2, y: 4 }, { x: 2, y: 4 });
    expect(one).toEqual({ verdict: 'partial', blocks: [{ x: 2, y: 4, colour: 'y' }] });
    // The rest of the block: a drag over the filled square adds only what is missing.
    expect(judge('double', s, { x: 2, y: 4 }, { x: 3, y: 5 }, 'y', one.blocks)).toMatchObject({ verdict: 'right' });
    expect(judge('double', s, { x: 2, y: 4 }, { x: 3, y: 5 }, 'y', one.blocks).blocks).toHaveLength(3);
    expect(judge('double', s, { x: 2, y: 4 }, { x: 2, y: 4 }, 'y', one.blocks).verdict).toBe('nothing');
    expect(judge('double', s, { x: 2, y: 4 }, { x: 3, y: 5 }, 'r').verdict).toBe('colour');
    // The same block without doubling, one too far, and a rectangle that is too big.
    expect(judge('double', s, { x: 1, y: 2 }, { x: 1, y: 2 }).verdict).toBe('wrong');
    expect(judge('double', s, { x: 2, y: 4 }, { x: 4, y: 5 }).verdict).toBe('wrong');
  });

  it('holds on to its square until the finger is well into the next', () => {
    const held = { x: 3, y: 4 };
    expect(nextPlace(11, null, 3.9, 4.1)).toEqual(held);
    expect(nextPlace(11, held, 4.1, 4.5)).toEqual(held);
    expect(nextPlace(11, held, 4.2, 4.5)).toEqual({ x: 4, y: 4 });
    expect(nextPlace(11, null, -0.1, 4)).toBeNull();
    expect(nextPlace(11, held, 11.5, 4.5)).toBeNull();
  });
});

describe('stars and words', () => {
  it('gives 3 stars for at most one miss over a level, 2 for at most four, and 1 for finishing', () => {
    expect([0, 1, 2, 4, 5, 99].map(plotterStars)).toEqual([3, 3, 2, 2, 1, 1]);
  });

  it('writes points with a real minus sign, and a move in words', () => {
    expect(point({ x: -3, y: 4 })).toBe('(\u22123,\u00a04)');
    expect(moveWords({ x: 3, y: 2 })).toBe('3 right, 2 up');
    expect(moveWords({ x: -4, y: 0 })).toBe('4 left');
    expect(moveWords({ x: 5, y: -3 })).toBe('5 right, 3 down');
    expect(moveWords({ x: 0, y: 0 })).toBe('nowhere');
  });
});

/**
 * What Pixel Plotter asks, level by level, and how an answer and a level are judged. Pure:
 * no drawing. The pictures are in pictures.ts, the names and order of the levels in core/catalog.ts.
 */

import { POINT_ART, QUARTER_ART, RUN_ART, SLIDE_ART, SMALL_ART, type GridArt } from './pictures';

export interface Cell {
  x: number;
  y: number;
}

export interface Block extends Cell {
  /** A letter of the palette in core/avatars.ts. */
  colour: string;
}

export type Kind = 'point' | 'run' | 'double' | 'slide';

/** One thing a child is asked. */
export interface Step {
  /** The blocks it puts on the grid. */
  blocks: Block[];
  /** The ends of what is asked: the same square for a single block. */
  from: Cell;
  to: Cell;
  colour: string;
  /** Level 4: the block of the small picture. */
  small?: Cell;
  /** Level 5: the block of the old picture, and its number there. */
  old?: Cell & { n: number };
}

export interface Picture {
  name: string;
  /** In the order they are asked. */
  steps: Step[];
  /** Level 5. */
  move?: { x: number; y: number };
}

export interface PlotterLevel {
  kind: Kind;
  /** The number of the first square, and how many there are along each axis. */
  low: number;
  size: number;
  skillId: string;
  difficulty: number;
  pictures: Picture[];
}

export const SMALL_SIZE = 6;

/** The squares of a grid written as rows, top row first, numbered from `low`. */
export function squares({ art }: GridArt, low = 0): (Block & { telling: boolean })[] {
  return art.flatMap((row, r) =>
    [...row].flatMap((ch, c) =>
      ch === '.' ? [] : [{ x: low + c, y: low + art.length - 1 - r, colour: ch.toLowerCase(), telling: ch !== ch.toLowerCase() }],
    ),
  );
}

export const same = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;

/** Whether a child who reads across and up the wrong way round lands on a square that stays empty. */
export const catchesSwap = (cell: Cell, picture: Cell[]): boolean =>
  cell.x !== cell.y && !picture.some((c) => c.x === cell.y && c.y === cell.x);

/** The same mix every time: neighbours in the drawing are not asked one after the other. */
function mix<T>(list: T[]): T[] {
  const n = list.length;
  const stride = [5, 7, 3, 2, 1].find((s) => gcd(s, n) === 1)!;
  return list.map((_, i) => list[(i * stride) % n]);
}
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * The order the squares of a picture are asked in: what gives it away last, each part mixed,
 * and first of all one that catches a swap of across and up.
 */
export function inOrder<T extends Cell & { telling: boolean }>(cells: T[]): T[] {
  const ordered = [...mix(cells.filter((c) => !c.telling)), ...mix(cells.filter((c) => c.telling))];
  const first = ordered.findIndex((c) => !c.telling && catchesSwap(c, cells));
  if (first > 0) ordered.unshift(...ordered.splice(first, 1));
  return ordered;
}

const single = (b: Block): Step => {
  const at = { x: b.x, y: b.y };
  return { blocks: [{ ...at, colour: b.colour }], from: at, to: at, colour: b.colour };
};

const points = (art: GridArt, low: number): Picture => ({ name: art.name, steps: inOrder(squares(art, low)).map(single) });

/** Every square from one to another in a row or a column, both ends included. */
export function line(a: Cell, b: Cell): Cell[] {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + Math.sign(b.x - a.x) * i, y: a.y + Math.sign(b.y - a.y) * i }));
}

/** The four squares, on a grid twice the size, that a small block becomes. */
export const doubled = ({ x, y }: Cell): Cell[] =>
  [0, 1].flatMap((dy) => [0, 1].map((dx) => ({ x: 2 * x + dx, y: 2 * y + dy })));

/** By the key a level has in the catalogue. */
export const PLOTTER_LEVELS: Record<string, PlotterLevel> = {
  // Across, then up.
  'pixel-plotter:1': {
    kind: 'point',
    low: 0,
    size: 11,
    skillId: 'coordinates',
    difficulty: 950,
    pictures: POINT_ART.map((art) => points(art, 0)),
  },
  // A run of blocks.
  'pixel-plotter:2': {
    kind: 'run',
    low: 0,
    size: 11,
    skillId: 'coordinates',
    difficulty: 1025,
    pictures: RUN_ART.map(({ name, runs }) => ({
      name,
      steps: runs.map(([x1, y1, x2, y2, colour]) => {
        const from = { x: x1, y: y1 };
        const to = { x: x2, y: y2 };
        return { from, to, colour, blocks: line(from, to).map((c) => ({ ...c, colour })) };
      }),
    })),
  },
  // Below zero.
  'pixel-plotter:3': {
    kind: 'point',
    low: -5,
    size: 11,
    skillId: 'coordinates-negative',
    difficulty: 1050,
    pictures: QUARTER_ART.map((art) => points(art, -5)),
  },
  // Twice the size.
  'pixel-plotter:4': {
    kind: 'double',
    low: 0,
    size: 2 * SMALL_SIZE,
    skillId: 'scaling',
    difficulty: 1050,
    pictures: SMALL_ART.map((art) => ({
      name: art.name,
      steps: inOrder(squares(art)).map(({ x, y, colour }) => {
        const blocks = doubled({ x, y }).map((c) => ({ ...c, colour }));
        return { blocks, from: blocks[0], to: blocks[3], colour, small: { x, y } };
      }),
    })),
  },
  // Slide it.
  'pixel-plotter:5': {
    kind: 'slide',
    low: 0,
    size: 11,
    skillId: 'translation',
    difficulty: 1075,
    pictures: SLIDE_ART.map((art) => ({
      name: art.name,
      move: art.move,
      // From the bottom up, row by row: the numbers are easy to follow.
      steps: squares(art)
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map((b, i) => {
          const to = { x: b.x + art.move.x, y: b.y + art.move.y };
          return { ...single({ ...to, colour: b.colour }), old: { x: b.x, y: b.y, n: i + 1 } };
        }),
    })),
  },
};

export type Verdict =
  /** The step is done. */
  | 'right'
  /** Level 4: some of the four squares are filled, and more are to come. */
  | 'partial'
  | 'wrong'
  /** Level 4: the right place in the wrong colour. */
  | 'colour'
  /** Nothing was asked of the grid: a tap where a drag is needed, or on squares already filled. */
  | 'nothing';

export interface Answer {
  verdict: Verdict;
  /** Right or partial: the blocks it puts down. Wrong or wrong colour: where the child put them. */
  blocks: Block[];
}

/**
 * What one move of a finger means: down on `a`, up on `b`. A single block goes where the finger
 * let go. `colour` is the one picked from the tray, on level 4; `filled` what is already there.
 */
export function judge(kind: Kind, step: Step, a: Cell, b: Cell, colour: string = step.colour, filled: Cell[] = []): Answer {
  const put = (cells: Cell[], c = colour) => cells.map(({ x, y }) => ({ x, y, colour: c }));
  if (kind === 'point' || kind === 'slide') {
    return { verdict: same(b, step.from) ? 'right' : 'wrong', blocks: put([b]) };
  }
  if (kind === 'run') {
    const ends = (same(a, step.from) && same(b, step.to)) || (same(a, step.to) && same(b, step.from));
    if (ends) return { verdict: 'right', blocks: step.blocks };
    // A tap is not a run. It costs nothing.
    if (same(a, b)) return { verdict: 'nothing', blocks: [] };
    const straight = a.x === b.x || a.y === b.y;
    return { verdict: 'wrong', blocks: put(straight ? line(a, b) : [a, b]) };
  }
  // A rectangle from corner to corner: one square for a tap, all four for a drag across.
  const xs = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const ys = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  const rect: Cell[] = [];
  for (let y = ys[0]; y <= ys[1]; y++) for (let x = xs[0]; x <= xs[1]; x++) rect.push({ x, y });
  const inside = rect.every((c) => step.blocks.some((k) => same(k, c)));
  const fresh = rect.filter((c) => !filled.some((f) => same(f, c)));
  if (fresh.length === 0) return { verdict: 'nothing', blocks: [] };
  if (!inside) return { verdict: 'wrong', blocks: put(fresh) };
  if (colour !== step.colour) return { verdict: 'colour', blocks: put(fresh) };
  const left = step.blocks.filter((k) => !filled.some((f) => same(f, k)) && !fresh.some((f) => same(f, k)));
  return { verdict: left.length === 0 ? 'right' : 'partial', blocks: put(fresh) };
}

/** Over a whole level: 3 stars for at most one miss, 2 for at most four, 1 for finishing. */
export const plotterStars = (misses: number): number => (misses <= 1 ? 3 : misses <= 4 ? 2 : 1);

/** A number as it is written on the grid, with a real minus sign. */
export const num = (n: number): string => (n < 0 ? `\u2212${-n}` : String(n));

// With a space that does not break, so that a point is never split over two lines.
export const point = ({ x, y }: Cell): string => `(${num(x)},\u00a0${num(y)})`;

/** "3 right, 2 up". No part for a way that is not gone. */
export function moveWords({ x, y }: Cell): string {
  const parts = [
    x !== 0 ? `${Math.abs(x)} ${x > 0 ? 'right' : 'left'}` : '',
    y !== 0 ? `${Math.abs(y)} ${y > 0 ? 'up' : 'down'}` : '',
  ];
  return parts.filter(Boolean).join(', ') || 'nowhere';
}

/** How far the finger must be from the middle of its square, in squares, before it is on another. */
const STICKY = 0.62;

/**
 * The square a finger is on, in places counted from the first square, or null off the grid.
 * It holds on to the square it has, so that a finger that rolls as it lifts does not move the block.
 */
export function nextPlace(size: number, current: Cell | null, col: number, row: number): Cell | null {
  if (current && Math.abs(col - current.x - 0.5) < STICKY && Math.abs(row - current.y - 0.5) < STICKY) return current;
  const x = Math.floor(col);
  const y = Math.floor(row);
  return x >= 0 && y >= 0 && x < size && y < size ? { x, y } : null;
}

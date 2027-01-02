import { pickItem, type RatedItem } from '../../core/elo';
import { KINDS, oneAnswer, solve, step, type Cell, type Kind, type Road } from './pattern';

/**
 * The five levels of Pattern Path: what each may ask, and how a turn is made. Pure, so that
 * it can be tested. Their names and order live in core/catalog.ts.
 */

export const TURNS = 6;
/** No stack is taller than this: it has to fit in the tray, and the voice knows these numbers. */
export const TALLEST = 9;

/** How a part that repeats is made of kinds: 0 for the first kind, 1 for the second. */
const SHAPES = { AB: [0, 1], ABB: [0, 1, 1], AAB: [0, 0, 1], ABC: [0, 1, 2] };
type Shape = keyof typeof SHAPES;

/** Which kind of question a turn is: a part that repeats, or stacks that grow by a step. */
export type Group = Shape | '+1' | '+2' | '-1';

export interface PatternItem extends RatedItem {
  group: Group;
  skillId: string;
  /** The places of the road, the gap among them. */
  length: number;
  gap: number;
  /** The first stack, in a road that grows. */
  start?: number;
}

export interface PatternLevel {
  /** The kinds of question of its six turns. The first listed is always asked first. */
  groups: Group[];
  items: PatternItem[];
}

/** How much taller each stack is than the one before, in a growing group. */
const stepOf = (group: Group): number => Number(group) || 0;

/** The road without its gap. `kinds` says which kind is the first, the second and the third. */
export function wholeRoad(item: PatternItem, kinds: readonly Kind[]): Cell[] {
  const shape = SHAPES[item.group as Shape];
  return Array.from({ length: item.length }, (_, i) =>
    shape ? kinds[shape[i % shape.length]] : item.start! + stepOf(item.group) * i,
  );
}

export function roadOf(item: PatternItem, kinds: readonly Kind[]): Road {
  return wholeRoad(item, kinds).map((cell, i) => (i === item.gap ? null : cell));
}

/*
 * Ratings. Steps within a level are very small, so that `pickItem` brings every road of a
 * level, and not mostly its easy end.
 */

function item(group: Group, skillId: string, length: number, gap: number, difficulty: number, start?: number): PatternItem {
  const key = `pattern-${group}:${start === undefined ? '' : `from${start}:`}${length}:gap${gap}`;
  return { key, group, skillId, length, gap, difficulty, start };
}

/** Roads with the gap at the end. */
const atEnd = (group: Shape, skillId: string, lengths: number[], base: number): PatternItem[] =>
  lengths.map((length) => item(group, skillId, length, length - 1, base + (length - lengths[0]) * 2));

/** Roads with the gap anywhere but at an end. Only those with one answer that a child can work out. */
const inside = (group: Shape, lengths: number[], base: number): PatternItem[] =>
  lengths
    .flatMap((length) => Array.from({ length: length - 2 }, (_, i) => item(group, 'patterns-gap', length, i + 1, base + length - lengths[0])))
    .filter((it) => {
      const road = roadOf(it, KINDS);
      const answer = wholeRoad(it, KINDS)[it.gap] as Kind;
      return solve(road) === answer && oneAnswer(road, answer, KINDS.filter((kind) => kind !== answer));
    });

const growing = (group: Group, start: number, shown: number, base: number): PatternItem =>
  item(group, 'patterns-grow', shown + 1, shown, base + start * 2, start);

/** By the key a level has in the catalogue. */
export const PATTERN_LEVELS: Record<string, PatternLevel> = {
  'pattern-path:1': { groups: ['AB', 'AB', 'AB', 'AB', 'AB', 'AB'], items: atEnd('AB', 'patterns-two', [5, 6, 7, 8], 850) },
  'pattern-path:2': {
    groups: ['ABB', 'ABB', 'ABB', 'AAB', 'AAB', 'AAB'],
    items: [...atEnd('ABB', 'patterns-twice', [7, 8, 9], 900), ...atEnd('AAB', 'patterns-twice', [7, 8, 9], 902)],
  },
  'pattern-path:3': { groups: ['ABC', 'ABC', 'ABC', 'ABC', 'ABC', 'ABC'], items: atEnd('ABC', 'patterns-three', [7, 8, 9], 930) },
  'pattern-path:4': {
    groups: ['AB', 'ABB', 'ABB', 'AAB', 'AAB', 'ABC'],
    // One turn only, and the first: every road of two is rated alike, so that any of them may open.
    items: [...inside('AB', [6, 7], 902).map((it) => ({ ...it, difficulty: 902 })), ...inside('ABB', [7, 8], 930), ...inside('AAB', [7, 8], 930), ...inside('ABC', [7, 8, 9], 950)],
  },
  'pattern-path:5': {
    groups: ['+1', '+1', '+2', '+2', '-1', '-1'],
    items: [
      // 1 2 3, then 4; and one road that shows four stacks first.
      ...[1, 2, 3, 4].map((start) => growing('+1', start, 3, 900)),
      growing('+1', 1, 4, 904),
      // 1 3 5, then 7; and 2 4 6, then 8.
      ...[1, 2].map((start) => growing('+2', start, 3, 920)),
      // 4 3 2, then 1, and on up to 7 6 5, then 4.
      ...[4, 5, 6, 7].map((start) => growing('-1', start, 3, 910)),
    ],
  },
};

function shuffle<T>(list: T[], rng: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The kinds of question of the six turns: the level's first one first, the others in a new order. */
export function turnGroups({ groups }: PatternLevel, rng: () => number = Math.random): Group[] {
  return [groups[0], ...shuffle(groups.slice(1), rng)];
}

export interface Turn {
  item: PatternItem;
  /** Which kind is the first, the second and the third of the pattern; the last one is spare. */
  kinds: Kind[];
  road: Road;
  answer: Cell;
  /** The three in the tray. */
  options: Cell[];
}

/**
 * How far the two wrong stacks are from the right one: some smaller, some bigger, some one of
 * each, so that size alone tells nothing.
 */
const WRONG_STACKS = [
  [-3, -2],
  [-2, -1],
  [-1, 1],
  [-2, 1],
  [-1, 2],
  [1, 2],
  [1, 3],
  [2, 3],
];
/**
 * How likely a pair is, by how many of its two stacks are on the road already. The right stack is
 * new to the road, so wrong ones are mostly new too: "the number not there yet" does not pick it.
 */
const STACKS_ON_ROAD = [1, 0.4, 0.05];
/**
 * On a road that goes by two, how much likelier a pair is that holds the number next by one (6
 * after 1 3 5). Without it, counting on by one and taking the nearest would be right.
 */
const NEXT_BY_ONE = 15;

/**
 * The right one and two others. Wrong kinds are those on the road, as far as there are any, so
 * that a block is not right just for being on the road.
 */
export function makeOptions(road: Road, answer: Cell, kinds: readonly Kind[], rng: () => number = Math.random): Cell[] {
  if (typeof answer === 'number') {
    const pairs = WRONG_STACKS.map((pair) => pair.map((away) => answer + away)).filter((pair) =>
      pair.every((n) => n >= 1 && n <= TALLEST),
    );
    const by = step(road);
    const byOne = Math.abs(by) === 2 ? answer - by / 2 : 0;
    const weights = pairs.map((pair) => STACKS_ON_ROAD[pair.filter((n) => road.includes(n)).length] * (pair.includes(byOne) ? NEXT_BY_ONE : 1));
    let at = rng() * weights.reduce((sum, w) => sum + w, 0);
    const pair = pairs.find((_, i) => (at -= weights[i]) < 0) ?? pairs[pairs.length - 1];
    return shuffle([answer, ...pair], rng);
  }
  const others = kinds.filter((kind) => kind !== answer);
  const onRoad = others.filter((kind) => road.includes(kind));
  const wrong = [...onRoad, ...shuffle(others.filter((kind) => !road.includes(kind)), rng)].slice(0, 2);
  return shuffle([answer, ...wrong], rng);
}

/**
 * The road of one turn: of the kind asked for, picked near the child's rating. The very first
 * turn of something new is the easiest there is. No road comes twice among the turns `before`,
 * those of this level: one that has not been asked goes first, and when all of its kind have
 * been, one comes again in other colours.
 */
export function makeTurn(
  level: PatternLevel,
  group: Group,
  theta: number,
  before: Turn[],
  easiest: boolean,
  rng: () => number = Math.random,
): Turn {
  const pool = level.items.filter((i) => i.group === group);
  const fresh = pool.filter((i) => before.every((t) => t.item.key !== i.key));
  const last = before[before.length - 1]?.item.key;
  const open = fresh.length ? fresh : pool.filter((i) => i.key !== last);
  const lowest = Math.min(...pool.map((i) => i.difficulty));
  const easy = pool.filter((i) => i.difficulty === lowest);
  const picked = easiest ? easy[Math.floor(rng() * easy.length)] : pickItem(theta, open, [], rng);
  const seen = new Set(before.map((t) => t.road.join()));
  let kinds: Kind[];
  let road: Road;
  do {
    kinds = shuffle([...KINDS], rng);
    road = roadOf(picked, kinds);
    // A road of stacks looks the same in any colours, and there are enough of those.
  } while (seen.has(road.join()) && typeof road[0] === 'string');
  const answer = wholeRoad(picked, kinds)[picked.gap];
  return { item: picked, kinds, road, answer, options: makeOptions(road, answer, kinds, rng) };
}

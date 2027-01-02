import { pickItem, type RatedItem } from '../../core/elo';

/**
 * What Moon Hopper asks. Pure: the items and their ratings, which kind of question each
 * turn of a level is, what may be picked next, and which numbers lie under dust.
 */

/** 'to' a number, the number 'after' or 'before' one, hop 'on', hop 'back'. */
export type Kind = 'to' | 'after' | 'before' | 'on' | 'back';

export interface Question extends RatedItem {
  kind: Kind;
  skillId: string;
  /** 'to': the number. 'after', 'before': the number named. 'on', 'back': the tile hopped from. */
  from: number;
  /** 'on', 'back': how many hops. Otherwise 0. */
  hops: number;
  /** The one right tile. */
  answer: number;
}

export interface Level {
  /** The road goes from 0 to this. */
  last: number;
  skillId: string;
  /** The first turn for a child new to the skill is this kind. */
  first: Kind;
  /** The kinds of its six turns, before they are mixed. */
  kinds: Kind[];
}

export const TURNS = 6;

const six = (kind: Kind): Kind[] => Array<Kind>(TURNS).fill(kind);

/** By the key a level has in the catalogue. */
export const LEVELS: Record<string, Level> = {
  'moon-hopper:1': { last: 10, skillId: 'number-order-10', first: 'to', kinds: six('to') },
  'moon-hopper:2': { last: 10, skillId: 'number-order-10', first: 'to', kinds: ['to', 'to', 'after', 'after', 'before', 'before'] },
  'moon-hopper:3': { last: 10, skillId: 'count-on-10', first: 'on', kinds: six('on') },
  'moon-hopper:4': { last: 10, skillId: 'count-back-10', first: 'back', kinds: six('back') },
  'moon-hopper:5': { last: 20, skillId: 'count-on-20', first: 'on', kinds: ['on', 'on', 'on', 'back', 'back', 'back'] },
};

/** Whether the hops of a question go over 10, from one side of it to the other. */
export const crossesTen = (q: Question): boolean => Math.min(q.from, q.answer) < 10 && Math.max(q.from, q.answer) > 10;

/**
 * The ratings of a level lie close together, so that `pickItem` brings the whole level and
 * not only its easy end: a longer hop is a little harder, and so is a bigger number.
 */
function item(key: string, level: string, kind: Kind, from: number, hops: number): Question {
  const answer = kind === 'after' ? from + 1 : kind === 'before' ? from - 1 : kind === 'back' ? from - hops : from + hops;
  const size = Math.max(from, answer);
  const base: Record<string, number> = {
    'moon-hopper:1': 840,
    'moon-hopper:2': kind === 'before' ? 930 : kind === 'after' ? 915 : 920,
    'moon-hopper:3': 990,
    'moon-hopper:4': 1010,
    'moon-hopper:5': kind === 'back' ? 1070 : 1060,
  };
  const step = level === 'moon-hopper:5' ? size + hops : size + 3 * hops;
  // Landing on 0 is stranger than landing on a number: it is not a child's first hop back.
  const zero = answer === 0 ? 5 : 0;
  return { key, kind, from, hops, answer, skillId: LEVELS[level].skillId, difficulty: base[level] + step + zero };
}

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Every question a level can ask. */
export function questions(level: string): Question[] {
  const { last, kinds } = LEVELS[level];
  const ask = (kind: Kind, from: number, hops = 0) =>
    item(`${level}:${kind}-${from}${hops ? `-${hops}` : ''}`, level, kind, from, hops);
  const of = (kind: Kind): Question[] => {
    if (kind === 'to') return range(1, level === 'moon-hopper:2' ? 9 : last).map((n) => ask(kind, n));
    if (kind === 'after') return range(1, 8).map((n) => ask(kind, n));
    if (kind === 'before') return range(2, 9).map((n) => ask(kind, n));
    const big = last === 20;
    const sizes = range(big ? 2 : 1, big ? 9 : 5);
    const moves = range(1, last).flatMap((from) => sizes.map((hops) => ask(kind, from, hops)));
    // To 20, a move that stays under 11 is one the child has had already.
    return moves.filter((q) => q.answer >= 0 && q.answer <= last && (!big || Math.max(q.from, q.answer) > 10));
  };
  return [...new Set(kinds)].flatMap(of);
}

/** Whether a right tile counts as found at the first try: not once the way has been shown. */
export const isFirstTry = (tries: number, shown: boolean): boolean => tries === 1 && !shown;

/** One turn to be filled: its kind, how many hops if it counts, and on the road to 20 whether it crosses 10. */
export interface Slot {
  kind: Kind;
  hops?: number;
  crossing?: boolean;
}

function shuffled<T>(list: T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * How many hops each turn counts: a different number each time, so that no one number is
 * worth guessing. To 10 there are five, so one of the middle ones comes twice. Over 10 a
 * move is at least 3 hops, so that there is more than one to pick from.
 */
function hopSizes(slots: Slot[], rng: () => number): number[] {
  if (slots[0].crossing === undefined) return shuffled([...range(1, 5), 2 + Math.floor(rng() * 3)], rng);
  const over = shuffled(range(3, 9), rng).slice(0, slots.filter((s) => s.crossing).length);
  const under = shuffled(range(2, 9).filter((n) => !over.includes(n)), rng);
  return slots.map((s) => (s.crossing ? over.pop()! : under.pop()!));
}

/**
 * The six turns of a level, mixed, never three of one kind in a row when there are two.
 * On the road to 20, two of the three on and two of the three back cross 10. A child new
 * to the skill starts with the level's first kind, and not over 10.
 */
export function turnPlan(level: string, isNew: boolean, rng: () => number = Math.random): Slot[] {
  const { kinds, first, last } = LEVELS[level];
  const seen: Partial<Record<Kind, number>> = {};
  const slots: Slot[] = kinds.map((kind) => {
    seen[kind] = (seen[kind] ?? 0) + 1;
    return last === 20 ? { kind, crossing: seen[kind]! < 3 } : { kind };
  });
  const mixed = new Set(kinds).size > 1;
  const counts = first === 'on' || first === 'back';
  for (;;) {
    const mixedUp = shuffled(slots, rng);
    const sizes = counts ? hopSizes(mixedUp, rng) : [];
    const order = mixedUp.map((s, i) => (counts ? { ...s, hops: sizes[i] } : s));
    const twice = order.some((s, i) => i > 0 && s.hops !== undefined && s.hops === order[i - 1].hops);
    const run = order.some((s, i) => i > 1 && s.kind === order[i - 1].kind && s.kind === order[i - 2].kind);
    // The first move of a new skill is short: one hop to 10, and not over 10 on the road to 20.
    const short = last === 20 ? 3 : 1;
    const hardStart = isNew && (order[0].kind !== first || order[0].crossing === true || (order[0].hops ?? 0) > short);
    if (!twice && !(mixed && run) && !hardStart) return order;
  }
}

/**
 * What may be picked for a turn. Nothing asked before in this level; not the same answer
 * twice in a row; and on levels that only name a number, never the tile the astronaut is on
 * or beside, so that a step gets nowhere.
 */
export function pool(level: string, slot: Slot, asked: Question[], at: number): Question[] {
  const previous = asked.at(-1);
  const used = new Set(asked.map((q) => q.key));
  return questions(level).filter(
    (q) =>
      q.kind === slot.kind &&
      (slot.hops === undefined || q.hops === slot.hops) &&
      (slot.crossing === undefined || crossesTen(q) === slot.crossing) &&
      !used.has(q.key) &&
      q.answer !== previous?.answer &&
      (q.hops > 0 || Math.abs(q.answer - at) > 1),
  );
}

/** The easiest of a pool, any of them if there are several: for a child's very first turn of a skill. */
export function easiest(items: Question[], rng: () => number = Math.random): Question {
  const low = Math.min(...items.map((q) => q.difficulty));
  const all = items.filter((q) => q.difficulty === low);
  return all[Math.floor(rng() * all.length)];
}

/** How many numbers lie under dust. */
export const DUSTY = 4;

/**
 * The tiles of level 2 under dust, for one question, with the astronaut on `at`. 0 and 10
 * are always clear, and so are the astronaut's tile and the number that is named: the child
 * counts from what can be read. The two neighbours of the right tile are never both hidden,
 * and no three hidden tiles lie together. The tile of a "hop to" is always one of them.
 */
export function dustTiles(q: Question, at: number, rng: () => number = Math.random): number[] {
  const clear = new Set([0, 10, at]);
  if (q.kind !== 'to') clear.add(q.from);
  const others = range(1, 9).filter((n) => !clear.has(n) && n !== q.answer);
  // A named neighbour's answer is under dust half of the time, so that dust tells nothing.
  const target = !clear.has(q.answer) && (q.kind === 'to' || rng() < 0.5);
  for (;;) {
    const dust = [...(target ? [q.answer] : []), ...shuffled(others, rng)].slice(0, DUSTY).sort((a, b) => a - b);
    const hidden = new Set(dust);
    const both = hidden.has(q.answer - 1) && hidden.has(q.answer + 1);
    const three = dust.some((n) => hidden.has(n + 1) && hidden.has(n + 2));
    if (!both && !three) return dust;
  }
}

/** The question of a turn: near the child's level, and the easiest there is for a child new to the skill. */
export function nextQuestion(
  level: string,
  slot: Slot,
  asked: Question[],
  at: number,
  theta: number,
  isNew: boolean,
  rng: () => number = Math.random,
): Question {
  const items = pool(level, slot, asked, at);
  return isNew && asked.length === 0 ? easiest(items, rng) : pickItem(theta, items, [], rng);
}

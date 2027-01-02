/**
 * What a road of blocks can be, and how to find the block that is missing from it,
 * from the blocks that can be seen. Pure, so that it can be tested.
 */

/** Kinds of block differ in colour, in the mark on them and in their note. */
export const KINDS = ['circle', 'star', 'wave', 'triangle'] as const;
export type Kind = (typeof KINDS)[number];

/** A block of one kind, or a stack so many blocks tall. */
export type Cell = Kind | number;

/** A road with its gap, which is null. */
export type Road = (Cell | null)[];

/**
 * The part that repeats: the shortest one that every block on the road agrees with, and that
 * comes at least twice. 0 if there is none.
 */
export function period(road: Road): number {
  for (let p = 1; p <= road.length / 2; p++) {
    if (road.every((cell, i) => cell === null || road.every((other, j) => other === null || (i - j) % p !== 0 || other === cell))) {
      return p;
    }
  }
  return 0;
}

/** How much taller each stack is than the one before it. 0 if they do not change by equal steps. */
export function step(road: Road): number {
  const known = road.flatMap((cell, i) => (typeof cell === 'number' ? [{ i, n: cell }] : []));
  if (known.length < 2) return 0;
  const [a, b] = known;
  const d = (b.n - a.n) / (b.i - a.i);
  return Number.isInteger(d) && known.every(({ i, n }) => n === a.n + d * (i - a.i)) ? d : 0;
}

/** What belongs in the gap, as a child would find it. Null if the road does not tell. */
export function solve(road: Road): Cell | null {
  const gap = road.indexOf(null);
  if (gap < 0) return null;
  if (road.some((cell) => typeof cell === 'number')) {
    const d = step(road);
    const i = road.findIndex((cell) => cell !== null);
    const answer = (road[i] as number) + d * (gap - i);
    return d !== 0 && answer > 0 ? answer : null;
  }
  const p = period(road);
  if (p === 0) return null;
  // Any block the same number of whole parts away from the gap.
  return road.find((cell, i) => cell !== null && (i - gap) % p === 0) ?? null;
}

/**
 * Whether a road has only one answer that a child could defend. `others` are the blocks that
 * are not the answer. Three things have to hold:
 * - none of the others completes a part that repeats, or stacks that change by equal steps;
 * - the road is not a mirror whatever goes in (the gap in the middle, both sides alike), where
 *   any block would do;
 * - on a road of two kinds the answer is seen twice at least. The tray then holds a kind that is
 *   not on the road, and one lone block is too little to say that it belongs there again.
 */
export function oneAnswer(road: Road, answer: Cell, others: readonly Cell[]): boolean {
  const gap = road.indexOf(null);
  const filled = (cell: Cell): Road => road.map((c, i) => (i === gap ? cell : c));
  if (typeof answer === 'number') return others.every((other) => step(filled(other)) === 0 && period(filled(other)) === 0);
  if (road.every((cell, i) => cell === road[road.length - 1 - i])) return false;
  const seen = road.filter((cell) => cell !== null);
  if (new Set(seen).size < 3 && seen.filter((cell) => cell === answer).length < 2) return false;
  return others.every((other) => period(filled(other)) === 0);
}

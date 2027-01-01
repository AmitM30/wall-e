/**
 * Elo-style mastery model (after Pelanek 2016).
 * Every first-try answer is a "match" between a child's skill rating (theta)
 * and an item's difficulty. Pure functions only, so they are easy to test.
 */

export interface RatedItem {
  key: string;
  difficulty: number;
}

/** Probability that a child at `theta` gets an item of `difficulty` right. */
export function expected(theta: number, difficulty: number): number {
  return 1 / (1 + 10 ** ((difficulty - theta) / 400));
}

/** Learning rate: move fast while we know little, slow down later. */
export function kFor(attempts: number): number {
  return attempts < 20 ? 32 : 16;
}

export function updateTheta(theta: number, difficulty: number, correct: boolean, k: number): number {
  return theta + k * ((correct ? 1 : 0) - expected(theta, difficulty));
}

/** Map a rating to a 0-100 meter between a skill's start and mastery ratings. */
export function masteryPct(theta: number, startTheta: number, masteryTheta: number): number {
  const pct = ((theta - startTheta) / (masteryTheta - startTheta)) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/**
 * Pick the item whose success chance is closest to `target` (default 80%),
 * skipping recently seen items. `rng` adds a little variety between equals.
 */
export function pickItem<T extends RatedItem>(
  theta: number,
  items: T[],
  recentKeys: string[] = [],
  rng: () => number = Math.random,
  target = 0.8,
): T {
  if (items.length === 0) throw new Error('pickItem: no items');
  const fresh = items.filter((it) => !recentKeys.includes(it.key));
  const pool = fresh.length > 0 ? fresh : items;
  let best = pool[0];
  let bestScore = Infinity;
  for (const it of pool) {
    const score = Math.abs(expected(theta, it.difficulty) - target) + rng() * 0.08;
    if (score < bestScore) {
      best = it;
      bestScore = score;
    }
  }
  return best;
}

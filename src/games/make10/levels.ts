import { bondItems, type BondItem } from './items';

/** Rockets in a level. */
export const SESSION_LAUNCHES = 6;

/**
 * Make-10 levels: each is a pool of bonds, played as six launches.
 * They climb from small tanks to big ones, and for ten from small gaps (easy
 * to see at a glance) to big ones. Their names and order live in core/catalog.ts.
 */
export interface Make10Level {
  /** The tank sizes it fills: one, or two that come in a mixed order. */
  targets: number[];
  /** Which "already in the tank" counts this level draws from; every one if left out. */
  haves?: number[];
}

/** By the key a level has in the catalogue. */
export const MAKE10_LEVELS: Record<string, Make10Level> = {
  'make10:1': { targets: [5] },
  'make10:6': { targets: [6, 7] },
  'make10:7': { targets: [8, 9] },
  'make10:2': { targets: [10], haves: [7, 8, 9] },
  'make10:3': { targets: [10], haves: [4, 5, 6] },
  'make10:4': { targets: [10], haves: [1, 2, 3] },
  'make10:5': { targets: [10] },
};

export function levelItems({ targets, haves }: Make10Level): BondItem[] {
  return targets.flatMap(bondItems).filter((i) => !haves || haves.includes(i.have));
}

/**
 * The tank size of each launch. Two sizes get three launches each, in a mixed
 * order that is new every time: never three of one size in a row.
 */
export function launchTargets({ targets }: Make10Level, rng: () => number = Math.random): number[] {
  const left = Array.from({ length: SESSION_LAUNCHES }, (_, i) => targets[i % targets.length]);
  if (targets.length === 1) return left;
  const order: number[] = [];
  while (left.length > 0) {
    const [a, b] = order.slice(-2);
    // After two of one size it is the other's turn. That never leaves three of one size for the end.
    const choices = left.filter((t) => a !== b || t !== b);
    const next = choices[Math.floor(rng() * choices.length)];
    order.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return order;
}

/**
 * Stars for a finished level. Finishing always earns one: there is no fail
 * state at this age. Two allows one miss, a launch whose first try was wrong.
 * Three needs every launch right first time.
 */
export function starsForLaunches(firstTryRight: number, launches: number): number {
  if (launches <= 0) return 0;
  const misses = launches - firstTryRight;
  if (misses <= 0) return 3;
  return misses === 1 ? 2 : 1;
}

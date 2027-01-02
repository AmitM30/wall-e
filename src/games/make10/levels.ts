import { bondItems, type BondItem } from './items';
import type { RoundItem } from './items';
import { takeItems } from './takeItems';
import { twoTanks } from './tank';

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
  /** How many blocks may be missing from a tank; any number of them if left out. */
  needs?: number[];
  /**
   * Groups of missing numbers, from easy to hard, for a level that is to have all kinds: each
   * group comes twice, and the rating picks inside it.
   */
  mix?: number[][];
}

/** By the key a level has in the catalogue. */
export const MAKE10_LEVELS: Record<string, Make10Level> = {
  'make10:1': { targets: [5] },
  // Each of these two asks for bigger stacks than the level before, so that they do not feel the same.
  'make10:6': { targets: [6, 7], needs: [2, 3, 4] },
  'make10:7': { targets: [8, 9], needs: [3, 4, 5, 6] },
  'make10:2': { targets: [10], needs: [1, 2, 3] },
  'make10:3': { targets: [10], needs: [4, 5, 6] },
  'make10:4': { targets: [10], needs: [7, 8, 9] },
  'make10:5': { targets: [10], mix: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] },
  // Two tanks: a full ten, and one to fill.
  'make10:9': { targets: [20] },
};

/**
 * Take-away levels, by catalogue key: the rocket arrives with a full tank, and some blocks
 * have to go. Each size of tank comes once in a level, so no two rockets are the same.
 */
export const TAKE_LEVELS: Record<string, Make10Level> = {
  'make10:8': { targets: [5, 6, 7, 8, 9, 10] },
};

/** The tanks of a level and all it can ask of them, of whichever kind it is. */
export function levelPlan(key: string): { take: boolean; targets: number[]; mix?: number[][]; items: RoundItem[] } {
  const level = MAKE10_LEVELS[key] ?? TAKE_LEVELS[key];
  const take = key in TAKE_LEVELS;
  return { take, targets: level.targets, mix: level.mix, items: take ? level.targets.flatMap(takeItems) : levelItems(level) };
}

/**
 * The rockets of a level, of those played, that are not picked again yet: the last two of this
 * size. Making 20 has more parts than a level has launches, so no rocket comes twice in it.
 */
export function notYetAgain(played: string[], pool: RoundItem[]): string[] {
  const ofSize = played.filter((key) => pool.some((i) => i.key === key));
  return twoTanks(pool[0].target) ? ofSize : ofSize.slice(-2);
}

export function levelItems({ targets, needs }: Make10Level): BondItem[] {
  return targets.flatMap(bondItems).filter((i) => !needs || needs.includes(i.need));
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

/** Each group twice, in an order that is new every time. The last group is the hard one and never comes first. */
function mixedGroups(groups: number[][], rng: () => number): number[][] {
  const left = [...groups, ...groups];
  const order: number[][] = [];
  while (left.length > 0) {
    const choices = order.length > 0 ? left : left.filter((g) => g !== groups[groups.length - 1]);
    const next = choices[Math.floor(rng() * choices.length)];
    order.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return order;
}

/** What each launch is picked from: the rockets of its size, and in a mixed level of its group. */
export function launchPools(
  { items, mix }: { items: RoundItem[]; mix?: number[][] },
  targets: number[],
  rng: () => number = Math.random,
): RoundItem[][] {
  const groups = mix && mixedGroups(mix, rng);
  return targets.map((target, i) => items.filter((item) => item.target === target && (!groups || groups[i].includes(item.need))));
}

/** The same launches, with one of the smallest tank moved to the front. */
export function smallestFirst(order: number[]): number[] {
  const at = order.indexOf(Math.min(...order));
  return [order[at], ...order.filter((_, i) => i !== at)];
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

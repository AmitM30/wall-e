import { bondItems, type BondItem } from './items';

/**
 * Make-10 levels: each is a pool of bonds, played as six launches.
 * The order climbs from small gaps (easy to see at a glance) to big ones.
 * Keys and names live in core/catalog.ts; index here matches index there.
 */
export interface Make10Level {
  target: 5 | 10;
  /** Which "already in the tank" counts this level draws from. */
  haves: number[];
}

export const MAKE10_LEVELS: Make10Level[] = [
  { target: 5, haves: [1, 2, 3, 4] },
  { target: 10, haves: [7, 8, 9] },
  { target: 10, haves: [4, 5, 6] },
  { target: 10, haves: [1, 2, 3] },
  { target: 10, haves: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
];

export function levelItems(level: Make10Level): BondItem[] {
  return bondItems(level.target).filter((i) => level.haves.includes(i.have));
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

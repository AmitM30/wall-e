import type { StarMap } from './stars';

/**
 * The game catalogue. Every game lists its levels here; the hub and the
 * level paths are drawn from this file. To add a level, add a line.
 */

export interface LevelEntry {
  key: string;
  name: string;
}

export interface GameEntry {
  id: string;
  scene: string;
  title: string;
  minAge: number;
  maxAge: number;
  /** Stars needed on a level before the next one opens. */
  unlockStars: number;
  levels: LevelEntry[];
}

export const CATALOG: GameEntry[] = [
  {
    id: 'make10',
    scene: 'Make10',
    title: 'Make 10',
    minAge: 4,
    maxAge: 7,
    unlockStars: 2,
    levels: [
      { key: 'make10:1', name: 'Make 5' },
      { key: 'make10:2', name: 'Nearly full' },
      { key: 'make10:3', name: 'Half way' },
      { key: 'make10:4', name: 'Nearly empty' },
      { key: 'make10:5', name: 'All mixed' },
    ],
  },
  {
    id: 'lander',
    scene: 'Lander',
    title: 'Lunar Lander',
    minAge: 9,
    maxAge: 14,
    unlockStars: 1,
    levels: [
      { key: 'lander:1', name: 'First landing' },
      { key: 'lander:2', name: 'Coming in hot' },
      { key: 'lander:3', name: 'Half a tank' },
      { key: 'lander:4', name: 'Mars' },
      { key: 'lander:5', name: 'Heavy cargo' },
    ],
  },
];

export function gameById(id: string): GameEntry {
  const g = CATALOG.find((k) => k.id === id);
  if (!g) throw new Error(`Unknown game: ${id}`);
  return g;
}

/** How far an age is from a game's range: 0 means the game fits. */
export function ageDistance(game: GameEntry, age: number): number {
  if (age < game.minAge) return game.minAge - age;
  if (age > game.maxAge) return age - game.maxAge;
  return 0;
}

export const fitsAge = (game: GameEntry, age: number): boolean => ageDistance(game, age) === 0;

/** Every game, best fit for this age first. Nothing is hidden. */
export function gamesFor(age: number): GameEntry[] {
  return [...CATALOG].sort((a, b) => ageDistance(a, age) - ageDistance(b, age));
}

export function isLevelOpen(game: GameEntry, stars: StarMap, index: number): boolean {
  if (index === 0) return true;
  return (stars[game.levels[index - 1].key] ?? 0) >= game.unlockStars;
}

/**
 * The level to point the child at: the first open one that does not yet have the
 * stars that open the next. Null when every level has them.
 */
export function nextLevel(game: GameEntry, stars: StarMap): number | null {
  const index = game.levels.findIndex((l, i) => isLevelOpen(game, stars, i) && (stars[l.key] ?? 0) < game.unlockStars);
  return index < 0 ? null : index;
}

export function gameStars(game: GameEntry, stars: StarMap): number {
  return game.levels.reduce((sum, l) => sum + (stars[l.key] ?? 0), 0);
}

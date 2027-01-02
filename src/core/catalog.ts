import type { StarMap } from './stars';

/**
 * The game catalogue. Every game lists its levels here; the hub and the
 * level paths are drawn from this file. To add a game, add an entry with its
 * learning path and its place on that path. To add a level, add a line where it
 * belongs among its game's levels. A key never changes its level, because stars are kept by
 * key: its number says when the level was added, not where it stands.
 * When a level goes in between two others, give the one after it `wasAfter` with the key it
 * used to follow. Without that, a child who had opened it would find it closed.
 */

export interface LevelEntry {
  key: string;
  name: string;
  /** The level this one used to follow, before others came in between: whoever had opened it keeps it. */
  wasAfter?: string;
}

/**
 * The learning paths, in the order they are shown. A path with no game yet is not
 * shown anywhere.
 */
export const PATHS = [
  { id: 'numbers', name: 'Numbers' },
  { id: 'art', name: 'Art' },
  { id: 'physics', name: 'Physics' },
] as const;

export type PathId = (typeof PATHS)[number]['id'];

export interface GameEntry {
  id: string;
  scene: string;
  title: string;
  path: PathId;
  /** Its place on the path, in learning order. The numbers have gaps, so that a game can go in between. */
  order: number;
  minAge: number;
  maxAge: number;
  /** Stars needed on a level before the next one opens. */
  unlockStars: number;
  levels: LevelEntry[];
}

const GAMES: GameEntry[] = [
  {
    id: 'make10',
    scene: 'Make10',
    title: 'Make 10',
    path: 'numbers',
    order: 10,
    minAge: 4,
    maxAge: 7,
    unlockStars: 2,
    levels: [
      { key: 'make10:1', name: 'Make 5' },
      { key: 'make10:6', name: 'Make 6 and 7' },
      { key: 'make10:7', name: 'Make 8 and 9' },
      { key: 'make10:2', name: 'Nearly full', wasAfter: 'make10:1' },
      { key: 'make10:3', name: 'Half way' },
      { key: 'make10:4', name: 'Nearly empty' },
      { key: 'make10:5', name: 'All mixed' },
      { key: 'make10:8', name: 'Take away' },
      { key: 'make10:9', name: 'Make 20' },
    ],
  },
  {
    id: 'pixel-plotter',
    scene: 'Plotter',
    title: 'Pixel Plotter',
    path: 'art',
    order: 40,
    minAge: 9,
    maxAge: 12,
    unlockStars: 1,
    levels: [
      { key: 'pixel-plotter:1', name: 'Across and up' },
      { key: 'pixel-plotter:2', name: 'Rows and columns' },
      { key: 'pixel-plotter:3', name: 'Below zero' },
      { key: 'pixel-plotter:4', name: 'Twice the size' },
      { key: 'pixel-plotter:5', name: 'Slide it' },
    ],
  },
  {
    id: 'push-roll',
    scene: 'PushRoll',
    title: 'Push and Roll',
    path: 'physics',
    order: 20,
    minAge: 7,
    maxAge: 10,
    unlockStars: 1,
    levels: [
      { key: 'push-roll:1', name: 'Push' },
      { key: 'push-roll:2', name: 'Friction' },
      { key: 'push-roll:3', name: 'Heavy and light' },
      { key: 'push-roll:4', name: 'Slope and speed' },
      { key: 'push-roll:5', name: 'All together' },
    ],
  },
  {
    id: 'lander',
    scene: 'Lander',
    title: 'Lunar Lander',
    path: 'physics',
    order: 30,
    minAge: 9,
    maxAge: 14,
    unlockStars: 1,
    levels: [
      { key: 'lander:1', name: 'First landing' },
      { key: 'lander:2', name: 'Coming in hot' },
      { key: 'lander:3', name: 'Half a tank' },
      { key: 'lander:6', name: 'Mars pulls harder' },
      { key: 'lander:7', name: 'Earth pulls hardest' },
      { key: 'lander:8', name: 'Hold steady' },
      { key: 'lander:9', name: 'Slow, then steady' },
      { key: 'lander:4', name: 'Measure Mars', wasAfter: 'lander:3' },
      { key: 'lander:5', name: 'Heavy cargo' },
    ],
  },
];

const pathIndex = (game: GameEntry): number => PATHS.findIndex((p) => p.id === game.path);

/** Every game, path by path and in learning order. Every list of games goes by this. */
export const CATALOG: GameEntry[] = [...GAMES].sort((a, b) => pathIndex(a) - pathIndex(b) || a.order - b.order);

export const gamesOn = (path: PathId): GameEntry[] => CATALOG.filter((g) => g.path === path);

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

/**
 * Open after enough stars on the level before it. What a child has once opened stays open:
 * a level with a star of its own, and one whose old neighbour has enough.
 */
export function isLevelOpen(game: GameEntry, stars: StarMap, index: number): boolean {
  if (index === 0) return true;
  const { key, wasAfter } = game.levels[index];
  const opensNext = (level: string) => (stars[level] ?? 0) >= game.unlockStars;
  return (stars[key] ?? 0) > 0 || opensNext(game.levels[index - 1].key) || (wasAfter !== undefined && opensNext(wasAfter));
}

/** The number a level has on its game's path. It moves when a level is added before it; the key never does. */
export function levelNumber(key: string): number {
  const index = gameById(key.split(':')[0]).levels.findIndex((l) => l.key === key);
  if (index < 0) throw new Error(`Unknown level: ${key}`);
  return index + 1;
}

export function gameStars(game: GameEntry, stars: StarMap): number {
  return game.levels.reduce((sum, l) => sum + (stars[l.key] ?? 0), 0);
}

/** The share of a game's stars that is enough to go on to the next game of its path. */
export const ENOUGH_SHARE = 2 / 3;

export const hasEnoughStars = (game: GameEntry, stars: StarMap): boolean =>
  gameStars(game, stars) >= Math.round(game.levels.length * 3 * ENOUGH_SHARE * 1000) / 1000;

/**
 * The level to point the child at: the first open one that does not yet have the
 * stars that open the next. When every level has them but the game does not have
 * enough stars, the first with fewer than 2, so that a game marked on the hub always
 * has a level marked too. Null otherwise.
 */
export function nextLevel(game: GameEntry, stars: StarMap): number | null {
  let index = game.levels.findIndex((l, i) => isLevelOpen(game, stars, i) && (stars[l.key] ?? 0) < game.unlockStars);
  if (index < 0 && !hasEnoughStars(game, stars)) index = game.levels.findIndex((l) => (stars[l.key] ?? 0) < 2);
  return index < 0 ? null : index;
}

/**
 * The game to point the child at on one path, as its place in `games` (one path, in
 * learning order): the first without enough stars. Null when every game has them.
 * A child with no stars at all on the path starts at the game that fits their age
 * best, the earlier one of two that fit as well. Nothing is locked by this.
 */
export function nextGame(games: GameEntry[], stars: StarMap, age: number): number | null {
  if (games.every((g) => hasEnoughStars(g, stars))) return null;
  if (games.every((g) => gameStars(g, stars) === 0)) {
    const distances = games.map((g) => ageDistance(g, age));
    return distances.indexOf(Math.min(...distances));
  }
  return games.findIndex((g) => !hasEnoughStars(g, stars));
}

import type { StarMap } from './stars';

/**
 * The game catalogue. Every game lists its levels here; the hub and the
 * level paths are drawn from this file. To add a level, add a line where it
 * belongs on the path. A key never changes its level, because stars are kept by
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
    id: 'moon-hopper',
    scene: 'MoonHopper',
    title: 'Moon Hopper',
    minAge: 4,
    maxAge: 7,
    unlockStars: 2,
    levels: [
      { key: 'moon-hopper:1', name: 'Numbers in order' },
      { key: 'moon-hopper:2', name: 'Before and after' },
      { key: 'moon-hopper:3', name: 'Count on' },
      { key: 'moon-hopper:4', name: 'Count back' },
      { key: 'moon-hopper:5', name: 'To 20' },
    ],
  },
  {
    id: 'push-roll',
    scene: 'PushRoll',
    title: 'Push and Roll',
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

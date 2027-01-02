import { gameById, levelNumber } from './catalog';
import type { StarMap } from './stars';
import type { Line } from './voice';

/**
 * Badges: each says one thing a child can do.
 *
 * They are worked out from the stars, and never stored or sent: the stars already
 * follow a child between devices and into a joined player, so the badges do too.
 * The pictures are original 10 x 10 pixel art with the palette in avatars.ts.
 */

export interface Badge {
  id: string;
  name: string;
  /** How to earn it, to read and to say aloud. */
  how: string;
  /** Stars needed on any one of `levels`. */
  stars: number;
  levels: string[];
  /** Colour of the cloth behind the picture. */
  bg: number;
  rows: string[];
}

/** Every level of a game, so that a level added to the catalogue counts by itself. */
const anyLevel = (game: string): string[] => gameById(game).levels.map((l) => l.key);

/** In the order they sit on the sash. */
export const BADGES: Badge[] = [
  {
    id: 'making-5',
    name: 'Making 5',
    how: `Get 2 stars on Make 10, level ${levelNumber('make10:1')}.`,
    stars: 2,
    levels: ['make10:1'],
    bg: 0x1d2b53,
    rows: ['..........', '.oo....oo.', '.oo....oo.', '..........', '....oo....', '....oo....', '..........', '.nn....nn.', '.nn....nn.', '..........'],
  },
  {
    id: 'making-10',
    name: 'Making 10',
    how: `Get 2 stars on Make 10, level ${levelNumber('make10:5')}.`,
    stars: 2,
    levels: ['make10:5'],
    bg: 0x264653,
    rows: ['..........', 'ooyyooyyoo', 'ooyyooyyoo', 'ooyyooyyoo', '..........', '..........', 'nnllnnllnn', 'nnllnnllnn', 'nnllnnllnn', '..........'],
  },
  {
    id: 'perfect-ten',
    name: 'Perfect ten',
    how: 'Get 3 stars on any Make 10 level.',
    stars: 3,
    levels: anyLevel('make10'),
    bg: 0x5b4b8a,
    rows: ['....yy....', '..yyyyyy..', '...yyyy...', '...y..y...', '..........', '.ww.wwwww.', 'www.ww.ww.', '.ww.ww.ww.', '.ww.ww.ww.', '.ww.wwwww.'],
  },
  {
    id: 'pattern-finder',
    name: 'Pattern finder',
    how: `Get 2 stars on Pattern Path, level ${levelNumber('pattern-path:1')}.`,
    stars: 2,
    levels: ['pattern-path:1'],
    bg: 0x14506a,
    rows: ['..www.....', '.wcccw....', '.wcccw....', '.wcccw....', '..www.....', '.....ww...', '......ww..', '..........', 'yymmyymmyy', 'yymmyymmyy'],
  },
  {
    id: 'pattern-fixer',
    name: 'Pattern fixer',
    how: `Get 2 stars on Pattern Path, level ${levelNumber('pattern-path:4')}.`,
    stars: 2,
    levels: ['pattern-path:4'],
    bg: 0x4a2a6a,
    rows: ['....yy....', '....yy....', '..........', '..wwwwww..', '...wwww...', '....ww....', 'yymm..mmyy', 'yymm..mmyy', 'gggggggggg', '..........'],
  },
  {
    id: 'first-roll',
    name: 'First roll',
    how: `Get 1 star on Push and Roll, level ${levelNumber('push-roll:1')}.`,
    stars: 1,
    levels: ['push-roll:1'],
    bg: 0x2a5a4a,
    rows: ['..........', '.....ww...', '....wccw..', '.....ww...', '..rrrrrrrr', 'w.rrrrrrrr', '...kk..kk.', 'w.kggkkggk', '...kk..kk.', 'nnnnnnnnnn'],
  },
  {
    id: 'perfect-stop',
    name: 'Perfect stop',
    how: 'Get 3 stars on any Push and Roll level.',
    stars: 3,
    levels: anyLevel('push-roll'),
    bg: 0x6a3d6e,
    rows: ['....wrrr..', '....wrrr..', '....w.....', '....w.....', '....w.....', '....w.....', '..ccwcc...', '.cwwwwwc..', 'cccccccccc', '..........'],
  },
  {
    id: 'first-landing',
    name: 'First landing',
    how: `Get 1 star on Lunar Lander, mission ${levelNumber('lander:1')}.`,
    stars: 1,
    levels: ['lander:1'],
    bg: 0x241b4b,
    rows: ['..........', '...wwww...', '..wwccww..', '..wwccww..', '..wwwwww..', '...dddd...', '..g....g..', '.gg....gg.', 'nnnnnnnnnn', '.nnnnnnnn.'],
  },
  {
    id: 'feather-landing',
    name: 'Feather landing',
    how: 'Get 2 stars on any Lunar Lander mission.',
    stars: 2,
    levels: anyLevel('lander'),
    bg: 0x1b4965,
    rows: ['......www.', '.....wwcw.', '...wwwcww.', '..wwwcwww.', '..wwcwww..', '..wcwww...', '...cwww...', '..c.w.....', '.c........', '..........'],
  },
  {
    id: 'fuel-saver',
    name: 'Fuel saver',
    how: 'Get 3 stars on any Lunar Lander mission.',
    stars: 3,
    levels: anyLevel('lander'),
    bg: 0x2b3a67,
    rows: ['..........', '..rrr..gg.', '..r.r.gg..', '.rrrrrrr..', '.rrryrrr..', '.rryyyrr..', '.ryyyyyr..', '.rryyyrr..', '.rrrrrrr..', '..........'],
  },
  {
    id: 'mars-pilot',
    name: 'Mars pilot',
    how: `Get 1 star on Lunar Lander, mission ${levelNumber('lander:4')}.`,
    stars: 1,
    levels: ['lander:4'],
    bg: 0x1a1a3e,
    rows: ['...wcccc..', '...wccc...', '...w......', '..rrrrrr..', '.rrorrrrr.', 'rrrrrrroor', 'rrrrrrrrrr', 'rroorrrrrr', '.rrrrrorr.', '..rrrrrr..'],
  },
  {
    id: 'heavy-lifter',
    name: 'Heavy lifter',
    how: `Get 1 star on Lunar Lander, mission ${levelNumber('lander:5')}.`,
    stars: 1,
    levels: ['lander:5'],
    bg: 0x35639c,
    rows: ['...wwww...', '..wwccww..', '..wwwwww..', '..y....y..', '.eeeeeeee.', '.esssssse.', '.eeeeeeee.', '.esssssse.', '.eeeeeeee.', '..........'],
  },
];

export function earnedBadges(stars: StarMap): Badge[] {
  return BADGES.filter((b) => b.levels.some((key) => (stars[key] ?? 0) >= b.stars));
}

/** Badges a result has just earned: those the stars give now and did not give before. */
export function newBadges(before: StarMap, after: StarMap): Badge[] {
  const had = earnedBadges(before);
  return earnedBadges(after).filter((b) => !had.includes(b));
}

/** A badge's name, said aloud. */
export const badgeLine = (b: Badge): Line => ({ key: `badge-${b.id}`, text: `${b.name}.` });

/** How to earn a badge, said aloud. */
export const howLine = (b: Badge): Line => ({ key: `how-${b.id}`, text: b.how });

/** What the voice says when a level ends with new badges. */
export const badgeNews = (badges: Badge[]): Line[] => [{ key: 'new-badge', text: 'New badge!' }, ...badges.map(badgeLine)];

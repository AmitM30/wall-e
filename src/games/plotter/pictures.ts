/**
 * Pixel Plotter's pictures, all our own. Data only; levels.ts turns them into what a child is asked.
 *
 * A grid is written as rows, the top row first, one letter a square in the palette of
 * core/avatars.ts. A capital letter is a part that gives the picture away: those blocks are
 * asked last, so that half the points do not tell what is coming.
 */

/** Rows and columns: 11 squares, numbered 0 to 10, or -5 to 5 below zero. */
export interface GridArt {
  name: string;
  art: string[];
}

/** A run of blocks, from one square to another in a row or a column. */
export type Run = [x1: number, y1: number, x2: number, y2: number, colour: string];

export interface RunArt {
  name: string;
  /** In the order they are asked. */
  runs: Run[];
}

export interface SlideArt extends GridArt {
  /** How far every block moves: right and up, less than 0 for left and down. */
  move: { x: number; y: number };
}

/** Level 1: single points, 0 to 10. */
export const POINT_ART: GridArt[] = [
  {
    name: 'A kite',
    art: [
      '......r....',
      '.....r.r...',
      '....r...r..',
      '.....r.r...',
      '......r....',
      '.....Y.....',
      '....Y......',
      '.....Y.....',
      '....Y......',
      '...Y.......',
      '...........',
    ],
  },
  {
    name: 'Cherries',
    art: [
      '...........',
      '......N....',
      '.....N.N...',
      '....N..N...',
      '...rr..N...',
      '...rr.rr...',
      '......rr...',
      '...........',
      '...........',
      '...........',
      '...........',
    ],
  },
  {
    name: 'A key',
    art: [
      '...........',
      '...........',
      '.yyy.......',
      '.y.yYYYY...',
      '.yyy.Y.Y...',
      '...........',
      '...........',
      '...........',
      '...........',
      '...........',
      '...........',
    ],
  },
];

/** Level 2: runs along rows and columns, mixed. */
export const RUN_ART: RunArt[] = [
  {
    name: 'A rocket',
    runs: [
      [4, 3, 6, 3, 'w'],
      [4, 4, 6, 4, 'w'],
      [4, 7, 6, 7, 'w'],
      [4, 8, 6, 8, 'w'],
      [4, 5, 4, 6, 'w'],
      [6, 5, 6, 6, 'w'],
      [3, 2, 3, 4, 'r'],
      [7, 2, 7, 4, 'r'],
      [5, 5, 5, 6, 'c'],
      [5, 9, 5, 10, 'r'],
      [4, 2, 6, 2, 'o'],
      [5, 0, 5, 1, 'y'],
    ],
  },
  {
    name: 'An umbrella',
    runs: [
      [2, 7, 8, 7, 'm'],
      [3, 8, 7, 8, 'p'],
      [1, 6, 9, 6, 'p'],
      [5, 9, 5, 10, 'e'],
      [0, 9, 0, 10, 'c'],
      [10, 8, 10, 9, 'c'],
      [5, 2, 5, 5, 'e'],
      [3, 1, 5, 1, 'e'],
      [3, 2, 3, 3, 'e'],
    ],
  },
  {
    name: 'A giraffe',
    runs: [
      [2, 3, 6, 3, 'y'],
      [2, 4, 6, 4, 'o'],
      [2, 0, 2, 2, 'y'],
      [4, 0, 4, 2, 'y'],
      [6, 0, 6, 2, 'y'],
      [1, 2, 1, 4, 'e'],
      [6, 5, 6, 8, 'y'],
      [5, 5, 5, 6, 'o'],
      [6, 9, 9, 9, 'y'],
      [6, 10, 7, 10, 'e'],
    ],
  },
];

/** Level 3: points in all four quarters. Column and row in the middle are 0. */
export const QUARTER_ART: GridArt[] = [
  {
    name: 'A turtle',
    art: [
      '...........',
      '.....L.....',
      '.....L.....',
      '..L.nnn.L..',
      '...n...n...',
      '...........',
      '...n...n...',
      '..L.n.n.L..',
      '...........',
      '...........',
      '...........',
    ],
  },
  {
    name: 'A fish',
    art: [
      '...........',
      '...........',
      '...........',
      '.O...oo....',
      '..O.o..o...',
      '...o..W.o..',
      '..O.o..o...',
      '.O...oo....',
      '...........',
      '...........',
      '...........',
    ],
  },
  {
    name: 'A hot air balloon',
    art: [
      '...........',
      '...........',
      '....rrr....',
      '...r...r...',
      '...r...r...',
      '....r.r....',
      '...........',
      '....EEE....',
      '....EEE....',
      '...........',
      '...........',
    ],
  },
];

/** Level 4: the small picture, 6 by 6, numbered 0 to 5. Each block becomes 2 by 2. */
export const SMALL_ART: GridArt[] = [
  { name: 'A duck', art: ['...yy.', '...yyo', 'y..y..', 'yyyy..', '.yy...', '......'] },
  { name: 'An apple', art: ['...n..', '..e...', '.rrr..', '.rrr..', '..r...', '......'] },
  { name: 'An ice lolly', art: ['..mm..', '..mm..', '..yy..', '..yy..', '..e...', '..e...'] },
];

/** Level 5: every block of the old picture moves the same way. No new block lands on an old one. */
export const SLIDE_ART: SlideArt[] = [
  {
    name: 'A candle',
    move: { x: 3, y: 2 },
    art: [
      '...........',
      '...........',
      '...........',
      '...........',
      '...........',
      '..y........',
      '..o........',
      '.mm........',
      '.mm........',
      '.mm........',
      '.ggg.......',
    ],
  },
  {
    name: 'A flower',
    move: { x: 5, y: -3 },
    art: [
      '...........',
      '.m.m.......',
      '..y........',
      '.m.m.......',
      '..n........',
      '.nn........',
      '..nn.......',
      '...........',
      '...........',
      '...........',
      '...........',
    ],
  },
  {
    name: 'A house',
    move: { x: -4, y: 3 },
    art: [
      '...........',
      '...........',
      '...........',
      '...........',
      '...........',
      '...........',
      '.......r...',
      '......rrr..',
      '......s.s..',
      '......ses..',
      '...........',
    ],
  },
];

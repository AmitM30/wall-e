import type * as Phaser from 'phaser';

/**
 * Player characters: original 10 x 10 pixel art, drawn from the grids below.
 * No image files and no third-party art, so they are free to use anywhere.
 * To add one, append an entry: ten rows of ten palette letters ('.' = empty).
 */

export const PALETTE: Record<string, number> = {
  k: 0x1a1a2e, // black
  w: 0xffffff, // white
  g: 0x9aa3b5, // grey
  d: 0x5b6478, // dark grey
  r: 0xe5484d, // red
  o: 0xf2913b, // orange
  y: 0xffd23f, // yellow
  n: 0x4cc26b, // green
  l: 0x9be36b, // light green
  b: 0x4a8fe7, // blue
  c: 0x7fdcff, // cyan
  p: 0x9b6dff, // purple
  m: 0xff8fb8, // pink
  s: 0xf2c79a, // sand
  e: 0x8a5a3b, // brown
};

export interface Avatar {
  id: string;
  name: string;
  /** Tile colour behind the character. */
  bg: number;
  rows: string[];
}

export const AVATAR_GRID = 10;

export const AVATARS: Avatar[] = [
  {
    id: 'astronaut',
    name: 'Astronaut',
    bg: 0x2b3a67,
    rows: ['..wwwwww..', '.wwwwwwww.', 'wwkkkkkkww', 'wkkcckkkkw', 'wkkckkkkkw', 'wkkkkkkkkw', 'wwkkkkkkww', '.wwwwwwww.', '..wggggw..', '..wwwwww..'],
  },
  {
    id: 'robot',
    name: 'Robot',
    bg: 0x264653,
    rows: ['....rr....', '....gg....', '.gggggggg.', '.gccggccg.', '.gccggccg.', '.gggggggg.', '.gdkdkdkg.', '.gggggggg.', '..dd..dd..', '..........'],
  },
  {
    id: 'alien',
    name: 'Alien',
    bg: 0x3d2c5e,
    rows: ['..nnnnnn..', '.nnnnnnnn.', 'nnnnnnnnnn', 'nkkknnkkkn', 'nkkknnkkkn', 'nnkknnkknn', '.nnnnnnnn.', '..nnkknn..', '...nnnn...', '....nn....'],
  },
  {
    id: 'monster',
    name: 'Monster',
    bg: 0xffe2a8,
    rows: ['..pppppp..', '.pppppppp.', 'ppwwwwpppp', 'ppwkkwpppp', 'ppwkkwpppp', 'ppwwwwpppp', 'pppppppppp', 'pwkwkwkwpp', 'pppppppppp', '.pp.pp.pp.'],
  },
  {
    id: 'ghost',
    name: 'Ghost',
    bg: 0x5b4b8a,
    rows: ['..wwwwww..', '.wwwwwwww.', 'wwwwwwwwww', 'wwkkwwkkww', 'wwkkwwkkww', 'wwwwwwwwww', 'wwwwkkwwww', 'wwwwwwwwww', 'wwwwwwwwww', 'w.ww.ww.ww'],
  },
  {
    id: 'cat',
    name: 'Cat',
    bg: 0x2f4858,
    rows: ['o........o', 'oo......oo', 'oooooooooo', 'oooooooooo', 'ookooookoo', 'oooooooooo', 'oooommoooo', 'ooowoowooo', '.oooooooo.', '..oooooo..'],
  },
  {
    id: 'dog',
    name: 'Dog',
    bg: 0x35524a,
    rows: ['.ee....ee.', 'eeesssseee', 'eessssssee', 'eeskssksee', 'eessssssee', '.ssskksss.', '.ssskksss.', '..ssmmss..', '...ssss...', '..........'],
  },
  {
    id: 'fox',
    name: 'Fox',
    bg: 0x1f3a5f,
    rows: ['o........o', 'oo......oo', 'ooo....ooo', 'oooooooooo', 'ookooookoo', 'woooooooow', 'wwooooooww', '.wwwkkwww.', '..wwwwww..', '...wwww...'],
  },
  {
    id: 'panda',
    name: 'Panda',
    bg: 0x6fbf8f,
    rows: ['kk......kk', 'kkwwwwwwkk', '.wwwwwwww.', 'wkkwwwwkkw', 'wkkwwwwkkw', 'wwwwwwwwww', 'wwwwkkwwww', 'wwwkwwkwww', '.wwwwwwww.', '..wwwwww..'],
  },
  {
    id: 'dragon',
    name: 'Dragon',
    bg: 0x5a2a3c,
    rows: ['y........y', 'yn......ny', '.nnnnnnnn.', 'nnnnnnnnnn', 'nnwknnwknn', 'nnnnnnnnnn', 'nnnnnnnnnn', 'nnknnnnknn', '.nnnnnnnn.', '..wnwwnw..'],
  },
  {
    id: 'unicorn',
    name: 'Unicorn',
    bg: 0x5b6dc9,
    rows: ['....yy....', '....yy....', 'mm.wwww.mm', 'mmwwwwwwmm', 'mwwkwwkwwm', 'mwwwwwwwwm', '.wwwwwwww.', '.wwmwwmww.', '..wwwwww..', '..........'],
  },
  {
    id: 'rocket',
    name: 'Rocket',
    bg: 0x1d2b53,
    rows: ['....rr....', '...rrrr...', '...wwww...', '..wwccww..', '..wwccww..', '..wwwwww..', '.rwwwwwwr.', 'rrwwwwwwrr', 'rr.oyyo.rr', '....yy....'],
  },
  {
    id: 'planet',
    name: 'Planet',
    bg: 0x241b4b,
    rows: ['..........', '...bbbb...', '..bbcbbb..', '.bbbbbbbb.', 'yyyyyyyyyy', '.bbbbbbbb.', '.bbbbbcbb.', '..bbbbbb..', '...bbbb...', '..........'],
  },
  {
    id: 'star',
    name: 'Star',
    bg: 0x3a2f6b,
    rows: ['....yy....', '....yy....', '...yyyy...', 'yyyyyyyyyy', '.yykyykyy.', '..yyyyyy..', '..yyyyyy..', '.yyy..yyy.', '.yy....yy.', '..........'],
  },
  {
    id: 'knight',
    name: 'Knight',
    bg: 0x4a3f35,
    rows: ['....rr....', '...rrr....', '..gggggg..', '.gggggggg.', '.gggggggg.', '.gkkkkkkg.', '.gggkkggg.', '.gggkkggg.', '.gggggggg.', '..gggggg..'],
  },
  {
    id: 'ninja',
    name: 'Ninja',
    bg: 0xb9c4d6,
    rows: ['..kkkkkk..', '.kkkkkkkk.', 'rrrrrrrrrr', 'kkkkkkkkkk', 'kssssssssk', 'kskssssksk', 'kkkkkkkkkk', 'kkkkkkkkkk', '.kkkkkkkk.', '..kkkkkk..'],
  },
  {
    id: 'owl',
    name: 'Owl',
    bg: 0x23395b,
    rows: ['e........e', 'ee......ee', 'eeeeeeeeee', 'ewwweewwwe', 'ewkweewkwe', 'ewwweewwwe', 'eeeeooeeee', 'eeeeooeeee', '.eeeeeeee.', '..eeeeee..'],
  },
  {
    id: 'frog',
    name: 'Frog',
    bg: 0x1f4f5f,
    rows: ['.ll....ll.', 'lwwl..lwwl', 'lwkllllkwl', 'llllllllll', 'llllllllll', 'lkllllllkl', 'llkkkkkkll', '.llllllll.', '..llllll..', '..........'],
  },
  {
    id: 'penguin',
    name: 'Penguin',
    bg: 0x8fd3f4,
    rows: ['..kkkkkk..', '.kkkkkkkk.', 'kkwwkkwwkk', 'kwkwwwwkwk', 'kwwwwwwwwk', 'kwwwoowwwk', 'kwwwoowwwk', 'kwwwwwwwwk', '.kwwwwwwk.', '..oo..oo..'],
  },
  {
    id: 'crab',
    name: 'Crab',
    bg: 0x1b4965,
    rows: ['r........r', 'rr......rr', '.r.rrrr.r.', '..rrrrrr..', '.rrkrrkrr.', 'rrrrrrrrrr', 'rrrrrrrrrr', '.rrrrrrrr.', '.r.r..r.r.', 'r..r..r..r'],
  },
];

export const avatarAt = (index: number): Avatar => AVATARS[((index % AVATARS.length) + AVATARS.length) % AVATARS.length];

/** Paint a picture's filled cells, centred on (x, y), each `cell` pixels square. */
export function drawGrid(g: Phaser.GameObjects.Graphics, x: number, y: number, cell: number, rows: string[]): void {
  const x0 = x - (cell * AVATAR_GRID) / 2;
  const y0 = y - (cell * AVATAR_GRID) / 2;
  rows.forEach((row, r) => {
    for (let c = 0; c < AVATAR_GRID; c++) {
      const color = PALETTE[row[c]];
      if (color === undefined) continue;
      // Overlap cells by a hair so no seams show when the canvas is scaled.
      g.fillStyle(color, 1).fillRect(x0 + c * cell, y0 + r * cell, cell + 0.6, cell + 0.6);
    }
  });
}

/** Draw a character tile centred on (x, y), `size` pixels square. */
export function drawAvatar(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, index: number): void {
  const a = avatarAt(index);
  const half = size / 2;
  g.fillStyle(a.bg, 1).fillRoundedRect(x - half, y - half, size, size, size * 0.18);
  g.lineStyle(Math.max(2, size / 28), 0xffffff, 0.9).strokeRoundedRect(x - half, y - half, size, size, size * 0.18);
  drawGrid(g, x, y, (size * 0.76) / AVATAR_GRID, a.rows);
}

/** The same character as inline SVG, for HTML screens such as the new-player form. */
export function avatarSvg(index: number, size: number): string {
  const a = avatarAt(index);
  const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
  const pad = 1.6;
  const view = AVATAR_GRID + pad * 2;
  let rects = '';
  a.rows.forEach((row, r) => {
    for (let c = 0; c < AVATAR_GRID; c++) {
      const color = PALETTE[row[c]];
      if (color !== undefined) rects += `<rect x="${c + pad}" y="${r + pad}" width="1.03" height="1.03" fill="${hex(color)}"/>`;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${view} ${view}" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true"><rect width="${view}" height="${view}" rx="2.4" fill="${hex(a.bg)}"/>${rects}</svg>`;
}

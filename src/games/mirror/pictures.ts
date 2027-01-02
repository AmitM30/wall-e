/**
 * The pictures of Mirror Blocks: our own block art, three packs of it.
 *
 * Only the part a child is given is written down: the left half of a picture with an
 * upright mirror, the top half of one with a flat mirror, the top left quarter of one with
 * two. The rest is its mirror image, so a picture cannot be anything but symmetric.
 * Letters are the palette of core/avatars.ts, '.' is an empty square. No black: it would
 * not show on the board.
 */

export type Pack = 'adventure' | 'animals' | 'space';

export const PACKS: Pack[] = ['adventure', 'animals', 'space'];

/** Where the mirror stands: up and down, across, or both. */
export type Mirror = 'upright' | 'flat' | 'two';

/** What a finished picture does for a moment. */
export type Move = 'lift' | 'hop' | 'flap' | 'sway' | 'spin' | 'drive' | 'blink' | 'shine';

export interface Picture {
  /** Also part of the item's key and of its spoken name, so it never changes. */
  id: string;
  pack: Pack;
  /** "An owl!", said when it is whole. */
  name: string;
  mirror: Mirror;
  part: string[];
  move: Move;
  /** For a blink: the squares of the whole picture that shut, as [column, row], and their colour when shut. */
  eyes?: { at: [number, number][]; lid: string };
}

const p = (
  pack: Pack,
  id: string,
  name: string,
  mirror: Mirror,
  move: Move,
  part: string[],
  eyes?: Picture['eyes'],
): Picture => ({ pack, id, name, mirror, move, part, eyes });

/** 6 by 6, one colour: levels 1 and 2. */
const SMALL: Picture[] = [
  p('adventure', 'crown', 'A crown!', 'upright', 'shine', ['...', '..y', 'y.y', 'yyy', 'yyy', '...']),
  p('adventure', 'castle', 'A castle!', 'upright', 'shine', ['g.g', 'ggg', 'ggg', 'g.g', 'gg.', 'gg.']),
  p('adventure', 'bell', 'A bell!', 'upright', 'sway', ['..o', '.oo', '.oo', '.oo', 'ooo', '..o']),
  p('adventure', 'balloon', 'A balloon!', 'upright', 'lift', ['.rr', 'rrr', 'rrr', '.rr', '.r.', '..r']),
  p('adventure', 'anchor', 'An anchor!', 'upright', 'sway', ['..b', '.b.', '.bb', '..b', 'b.b', '.bb']),
  p('adventure', 'tree', 'A tree!', 'upright', 'sway', ['..n', '.nn', '..n', '.nn', 'nnn', '..n']),

  p('animals', 'cat', 'A cat!', 'upright', 'blink', ['o..', 'oo.', 'ooo', 'o.o', 'oo.', '.oo'], {
    at: [
      [1, 3],
      [4, 3],
    ],
    lid: 'e',
  }),
  p('animals', 'rabbit', 'A rabbit!', 'upright', 'hop', ['.w.', '.w.', '.ww', 'w.w', 'www', '.ww']),
  p('animals', 'butterfly', 'A butterfly!', 'upright', 'flap', ['mm.', 'mmm', '.mm', '..m', '.mm', '.m.']),
  p('animals', 'frog', 'A frog!', 'upright', 'hop', ['nn.', 'n.n', 'nnn', 'n..', 'nnn', 'n.n']),
  p('animals', 'crab', 'A crab!', 'upright', 'sway', ['r.r', 'rrr', '.r.', '.rr', 'rrr', 'r.r']),
  p('animals', 'heart-bug', 'A beetle!', 'upright', 'sway', ['.p.', '..p', 'ppp', '.pp', 'ppp', '.pp']),

  p('space', 'rocket', 'A rocket!', 'upright', 'lift', ['..c', '.cc', '.c.', '.cc', 'ccc', 'c.c']),
  p('space', 'alien', 'An alien!', 'upright', 'blink', ['l..', '.ll', 'lll', 'l.l', '.ll', '..l'], {
    at: [
      [1, 3],
      [4, 3],
    ],
    lid: 'n',
  }),
  p('space', 'saucer', 'A flying saucer!', 'upright', 'lift', ['...', '..c', '.cc', 'ccc', '...', 'c.c']),
  p('space', 'robot', 'A robot!', 'upright', 'blink', ['..g', 'ggg', 'g.g', 'ggg', 'g..', 'ggg'], {
    at: [
      [1, 2],
      [4, 2],
    ],
    lid: 'd',
  }),
  p('space', 'star', 'A star!', 'upright', 'spin', ['..y', '..y', 'yyy', '.yy', '.yy', 'yy.']),
  p('space', 'lander', 'A moon lander!', 'upright', 'lift', ['..s', '.ss', '.ss', 'sss', '.s.', 'ss.']),
];

/** 8 by 8, two or three colours: level 3. Never more than 14 blocks to place. */
const COLOURED: Picture[] = [
  p('adventure', 'fort', 'A castle!', 'upright', 'shine', ['....', '.r..', 'rrr.', 'g.g.', 'gggg', 'g..e', 'g..e', '....']),
  p('adventure', 'air-balloon', 'A balloon!', 'upright', 'lift', ['..ry', '.rry', '.rry', '..ry', '..e.', '..ee', '....', '....']),
  p('adventure', 'kings-crown', 'A crown!', 'upright', 'shine', ['....', '....', 'y..y', 'yy.y', 'yyyy', 'ryby', '....', '....']),
  p('adventure', 'camp-tent', 'A tent!', 'upright', 'shine', ['....', '...r', '...o', '..oo', '..oe', '.ooe', 'ooee', '....']),

  p('animals', 'owl', 'An owl!', 'upright', 'blink', ['....', 'e...', 'eeee', 'ewbe', 'e..y', '..ee', '..y.', '....'], {
    at: [
      [1, 3],
      [2, 3],
      [5, 3],
      [6, 3],
    ],
    lid: 's',
  }),
  p('animals', 'big-butterfly', 'A butterfly!', 'upright', 'flap', ['....', '..e.', 'pp.e', 'pype', '.ppe', 'pp..', '....', '....']),
  p('animals', 'bunny', 'A rabbit!', 'upright', 'hop', ['....', '.wm.', '.wm.', '.www', 'wbww', '.wwm', '....', '....'], {
    at: [
      [1, 4],
      [6, 4],
    ],
    lid: 'g',
  }),
  p('animals', 'pond-frog', 'A frog!', 'upright', 'hop', ['....', '.wb.', '.nnn', 'nnnn', 'nrrr', 'n...', '....', '....'], {
    at: [
      [1, 1],
      [2, 1],
      [5, 1],
      [6, 1],
    ],
    lid: 'n',
  }),

  p('space', 'big-rocket', 'A rocket!', 'upright', 'lift', ['....', '...r', '..rr', '..wc', '..ww', '.rww', 'rr.o', '....']),
  p('space', 'ufo', 'A flying saucer!', 'upright', 'lift', ['....', '...c', '..cc', '.ggg', 'gygg', '..g.', '.y..', '....']),
  p('space', 'green-alien', 'An alien!', 'upright', 'blink', ['....', 'y...', '.l..', '.lll', 'lwwl', '.lll', '..lm', '....'], {
    at: [
      [1, 4],
      [2, 4],
      [5, 4],
      [6, 4],
    ],
    lid: 'n',
  }),
  p('space', 'big-robot', 'A robot!', 'upright', 'blink', ['...r', '.ggg', '.gcg', '.ggg', '.gyy', '...g', '....', '....'], {
    at: [
      [2, 2],
      [5, 2],
    ],
    lid: 'd',
  }),
];

/** 8 by 8, standing whole on still water or ice: level 4. The top half is given, and what is built is its reflection. */
const FLAT: Picture[] = [
  p('adventure', 'boat', 'A boat on the water!', 'flat', 'sway', ['...r....', '...ww...', '...www..', '.eeeeee.']),
  p('adventure', 'mountain', 'A mountain and its lake!', 'flat', 'shine', ['..w.....', '.www....', '.gggg.n.', 'ggggggnn']),
  p('adventure', 'pine', 'A tree by the water!', 'flat', 'sway', ['..n.....', '.nnn....', 'nnnnn.l.', '..e..lll']),

  p('animals', 'duck', 'A duck on the water!', 'flat', 'sway', ['....yy..', '....ydoo', 'y..yyy..', 'yyyyyy..']),
  p('animals', 'whale', 'A whale in the sea!', 'flat', 'drive', ['.....c.c', 'b.....c.', 'bb.bbbbb', '.bbbbbwb']),
  p('animals', 'snail', 'A snail by the pond!', 'flat', 'drive', ['......y.', '..ee..y.', '.eooe.yy', 'yyyyyyyy']),

  p('space', 'ice-saucer', 'A flying saucer over the ice!', 'flat', 'lift', ['...cc...', '..cccc..', 'gygggggg', '.g....y.']),
  p('space', 'moon-lander', 'A moon lander on the ice!', 'flat', 'lift', ['...ww.r.', '..wccwr.', '..wwww..', '.g....g.']),
  p('space', 'buggy', 'A moon buggy on the ice!', 'flat', 'drive', ['.c....g.', '.g....gg', 'wwwwwww.', '.dd..dd.']),
];

/** 10 by 10 with two mirrors: level 5. The top left quarter is given. */
const QUARTERED: Picture[] = [
  p('adventure', 'jewel', 'A jewel!', 'two', 'shine', ['....c', '...c.', '..c..', '.c..b', 'c..bb']),
  p('adventure', 'compass', 'A compass!', 'two', 'spin', ['....r', '....r', '..y.r', '...yy', 'rrryy']),
  p('adventure', 'hourglass', 'An hourglass!', 'two', 'sway', ['eeeee', '.e...', '..e.y', '...ey', '....e']),

  p('animals', 'wings', 'A butterfly!', 'two', 'flap', ['.....', 'ppp..', 'pyppe', 'ppppe', '..ppe']),
  p('animals', 'spider', 'A spider!', 'two', 'sway', ['g....', '.g...', '..gpp', '...pp', 'gggpr']),
  p('animals', 'starfish', 'A starfish!', 'two', 'sway', ['oo...', 'ooo..', '.ooyo', '..ooo', '..ooy']),

  p('space', 'sun', 'The sun!', 'two', 'spin', ['....o', '.o...', '...yy', '..yyy', 'o.yyy']),
  p('space', 'satellite', 'A satellite!', 'two', 'sway', ['....y', '....g', 'bb..g', 'bb.gc', 'bbggc']),
  p('space', 'twinkle', 'A twinkling star!', 'two', 'spin', ['....c', '....c', '...cw', '..cww', 'cccww']),
];

export const PICTURES: Picture[] = [...SMALL, ...COLOURED, ...FLAT, ...QUARTERED];

const mirrored = (row: string) => [...row].reverse().join('');

/** The whole picture, both sides of its mirror. */
export function wholeRows({ mirror, part }: Picture): string[] {
  const across = mirror === 'flat' ? part : part.map((row) => row + mirrored(row));
  return mirror === 'upright' ? across : [...across, ...[...across].reverse()];
}

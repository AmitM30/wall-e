import { describe, expect, it } from 'vitest';
import { PALETTE } from '../src/core/avatars';
import { gameById } from '../src/core/catalog';
import { applyAttempt, newSkillState, stateLabel } from '../src/core/progress';
import { skillById } from '../src/core/skills';
import {
  MIRROR_LEVELS,
  coloursOf,
  fold,
  isGiven,
  isWhole,
  itemsFor,
  makeTurn,
  nextPicture,
  picturesFor,
  tapPlace,
  toPlace,
  turnFor,
  twins,
  type Built,
  type Turn,
} from '../src/games/mirror/levels';
import { IDEA_LINES, mirrorLines, nameLine } from '../src/games/mirror/lines';
import { PACKS, PICTURES, wholeRows } from '../src/games/mirror/pictures';
import { coreAt, crossed, paint, startStroke, takeBack, type Grid } from '../src/games/mirror/stroke';
import { starsForLaunches } from '../src/games/make10/levels';

/** Every picture on every level that asks it, each way round it can come. */
const allTurns: { name: string; key: string; turn: Turn }[] = Object.entries(MIRROR_LEVELS).flatMap(([key, level]) =>
  PACKS.flatMap((pack) =>
    picturesFor(level, pack).flatMap((picture) =>
      (level.mirror === 'two' ? [false] : [false, true]).map((other) => ({
        name: `${key} ${picture.id}${other ? ' the other way' : ''}`,
        key,
        turn: makeTurn(level, picture, other, other),
      })),
    ),
  ),
);

const answer = (turn: Turn): Built =>
  new Map(turn.target.flatMap((letter, i) => (letter !== '.' && !isGiven(turn, i) ? [[i, letter] as const] : [])));

describe('the pictures of Mirror Blocks', () => {
  it('have their own ids, and are the size their part makes', () => {
    expect(new Set(PICTURES.map((p) => p.id)).size).toBe(PICTURES.length);
    for (const p of PICTURES) {
      const rows = wholeRows(p);
      expect([6, 8, 10], p.id).toContain(rows.length);
      for (const row of rows) expect(row.length, p.id).toBe(rows.length);
      for (const letter of rows.join('')) if (letter !== '.') expect(Object.keys(PALETTE), p.id).toContain(letter);
      // Black does not show on the board.
      expect(rows.join(''), p.id).not.toContain('k');
    }
  });

  it('are symmetric over their mirror', () => {
    for (const p of PICTURES) {
      const rows = wholeRows(p);
      const across = rows.map((row) => [...row].reverse().join(''));
      if (p.mirror !== 'flat') expect(across, p.id).toEqual(rows);
      if (p.mirror !== 'upright') expect([...rows].reverse(), p.id).toEqual(rows);
    }
  });

  it('have at least six of the small grid in every pack, and some of each other size', () => {
    for (const pack of PACKS) {
      expect(picturesFor(MIRROR_LEVELS['mirror-blocks:1'], pack).length).toBeGreaterThanOrEqual(6);
      for (const level of Object.values(MIRROR_LEVELS)) expect(picturesFor(level, pack).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('have the colours their level allows, and enough to place but not too much', () => {
    for (const { name, key, turn } of allTurns) {
      const level = MIRROR_LEVELS[key];
      const colours = new Set(turn.target.filter((l) => l !== '.'));
      expect(colours.size, name).toBeGreaterThanOrEqual(level.tray ? 2 : 1);
      // Level 3 has two or three colours, as the spec says. The later ones may have four.
      expect(colours.size, name).toBeLessThanOrEqual(!level.tray ? 1 : key === 'mirror-blocks:3' ? 3 : 4);
      // Every colour to be placed is on the given side, so that it is in the tray.
      expect(coloursOf(turn).sort(), name).toEqual([...colours].sort());
      expect(toPlace(turn), name).toBeGreaterThanOrEqual(6);
      if (['mirror-blocks:1', 'mirror-blocks:2', 'mirror-blocks:3'].includes(key)) {
        expect(toPlace(turn), name).toBeLessThanOrEqual(14);
      }
    }
  });

  it('shut eyes that are there', () => {
    for (const p of PICTURES.filter((pic) => pic.move === 'blink')) {
      const rows = wholeRows(p);
      const { at, lid } = p.eyes!;
      expect(at.length, p.id).toBeGreaterThan(0);
      expect(PALETTE[lid], p.id).toBeDefined();
      for (const [c, r] of at) {
        const letter = rows[r][c];
        // A hole with blocks all round it, or a block of a colour that eyes have.
        if (letter === '.') {
          for (const near of [rows[r - 1]?.[c], rows[r + 1]?.[c], rows[r][c - 1], rows[r][c + 1]]) {
            expect(near ?? '.', p.id).not.toBe('.');
          }
        } else {
          expect('bcwy', p.id).toContain(letter);
        }
        expect(letter, p.id).not.toBe(lid);
        // Both eyes shut.
        expect(at, p.id).toContainEqual([rows.length - 1 - c, r]);
      }
    }
  });
});

describe('a turn of Mirror Blocks', () => {
  it('is on the catalogue level for level', () => {
    expect(gameById('mirror-blocks').levels.map((l) => l.key)).toEqual(Object.keys(MIRROR_LEVELS));
    for (const level of Object.values(MIRROR_LEVELS)) expect(skillById(level.skillId).games).toContain('mirror-blocks');
    expect(Object.keys(IDEA_LINES)).toEqual(Object.keys(MIRROR_LEVELS));
  });

  it('is whole when the answer is built, and only then', () => {
    for (const { name, turn } of allTurns) {
      const built = answer(turn);
      expect(isWhole(fold(turn, built)), name).toBe(true);
      const [first] = built.keys();
      built.delete(first);
      expect(fold(turn, built).missing, name).toEqual([first]);
    }
  });

  it('gives half a picture, or a quarter with two mirrors', () => {
    for (const { name, turn } of allTurns) {
      const given = turn.target.filter((_, i) => isGiven(turn, i)).length;
      expect(given, name).toBe(turn.target.length / (turn.mirror === 'two' ? 4 : 2));
      for (let i = 0; i < turn.target.length; i++) {
        for (const twin of twins(turn, i)) {
          expect(turn.target[twin], name).toBe(turn.target[i]);
          if (isGiven(turn, i)) expect(isGiven(turn, twin), name).toBe(false);
        }
      }
    }
  });

  it('takes a block out on a second tap, and repaints one of another colour', () => {
    const turn = makeTurn(MIRROR_LEVELS['mirror-blocks:3'], picturesFor(MIRROR_LEVELS['mirror-blocks:3'], 'animals')[0]);
    const empty = turn.target.findIndex((_, i) => !isGiven(turn, i));
    const built: Built = new Map();
    tapPlace(turn, built, empty, 'e');
    tapPlace(turn, built, empty, 'w');
    expect(built.get(empty)).toBe('w');
    tapPlace(turn, built, empty, 'w');
    expect(built.size).toBe(0);
    // The given side cannot be changed.
    tapPlace(turn, built, 0, 'e');
    expect(built.size).toBe(0);
  });

  it('names a wrong block and a missing twin', () => {
    const turn = makeTurn(MIRROR_LEVELS['mirror-blocks:3'], picturesFor(MIRROR_LEVELS['mirror-blocks:3'], 'animals')[0]);
    const built = answer(turn);
    const [a, b] = built.keys();
    built.set(a, built.get(a) === 'w' ? 'e' : 'w');
    built.delete(b);
    const blank = turn.target.findIndex((l, i) => l === '.' && !isGiven(turn, i));
    built.set(blank, 'e');
    const found = fold(turn, built);
    expect(found.wrong.sort()).toEqual([a, blank].sort());
    expect(found.missing).toEqual([b]);
  });

  it('cannot be won by filling everything, nothing, or copying the given side without mirroring it', () => {
    for (const { name, turn } of allTurns) {
      const half = turn.size / 2;
      expect(isWhole(fold(turn, new Map())), name).toBe(false);
      for (const colour of coloursOf(turn)) {
        const all: Built = new Map(turn.target.flatMap((_, i) => (isGiven(turn, i) ? [] : [[i, colour] as const])));
        expect(isWhole(fold(turn, all)), name).toBe(false);
      }
      // Each given block slid across the line as it is, not turned over.
      const slid: Built = new Map();
      turn.target.forEach((letter, i) => {
        if (letter === '.' || !isGiven(turn, i)) return;
        const acrossBy = turn.fromRight ? -half : half;
        if (turn.mirror !== 'flat') slid.set(i + acrossBy, letter);
        if (turn.mirror !== 'upright') slid.set(i + half * turn.size, letter);
        if (turn.mirror === 'two') slid.set(i + half * turn.size + half, letter);
      });
      expect(isWhole(fold(turn, slid)), name).toBe(false);
    }
  });
});

describe('which picture comes next', () => {
  const play = (key: string, pack: (typeof PACKS)[number], theta: number, isNew: boolean, rng: () => number) => {
    const items = itemsFor(key, pack);
    const played: string[] = [];
    for (let i = 0; i < MIRROR_LEVELS[key].turns; i++) played.push(nextPicture(items, theta, played, isNew, rng).key);
    return { items, played };
  };

  it('is every picture of the pack before any comes again, and never the same twice in a row', () => {
    let seed = 1;
    const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const key of Object.keys(MIRROR_LEVELS)) {
      for (const pack of PACKS) {
        const seen = new Map<string, number>();
        for (let game = 0; game < 200; game++) {
          const { items, played } = play(key, pack, 700 + Math.floor(rng() * 600), game % 2 === 0, rng);
          const inOne = Math.min(MIRROR_LEVELS[key].turns, items.length);
          expect(new Set(played.slice(0, inOne)).size, `${key} ${pack}`).toBe(inOne);
          played.slice(1).forEach((k, i) => expect(k).not.toBe(played[i]));
          played.forEach((k) => seen.set(k, (seen.get(k) ?? 0) + 1));
        }
        for (const item of itemsFor(key, pack)) expect(seen.get(item.key) ?? 0, item.key).toBeGreaterThan(100);
      }
    }
  });

  it('starts a child who is new to the skill with the easiest', () => {
    const items = itemsFor('mirror-blocks:1', 'adventure');
    const first = nextPicture(items, 950, [], true);
    expect(first.difficulty).toBe(Math.min(...items.map((i) => i.difficulty)));
  });

  it('does not call a child in need of help who gets it right at the first try', () => {
    let state = newSkillState('child', 'symmetry-line');
    for (const item of itemsFor('mirror-blocks:1', 'space')) state = applyAttempt(state, item.difficulty, true, 1).next;
    expect(stateLabel(state)).not.toBe('needs help');
  });
});

describe('the ways a picture comes', () => {
  it('are three pictures with two mirrors, and six on every other level, with the same stars', () => {
    expect(Object.values(MIRROR_LEVELS).map((l) => l.turns)).toEqual([6, 6, 6, 6, 3]);
    expect([0, 1, 2].map((misses) => starsForLaunches(3 - misses, 3))).toEqual([3, 2, 1]);
  });

  it('are never the same twice in a level', () => {
    let seed = 7;
    const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [key, level] of Object.entries(MIRROR_LEVELS)) {
      for (const pack of PACKS) {
        const items = itemsFor(key, pack);
        for (let game = 0; game < 200; game++) {
          const played: string[] = [];
          const turns: Turn[] = [];
          for (let i = 0; i < level.turns; i++) {
            const item = nextPicture(items, 700 + Math.floor(rng() * 600), played, game % 2 === 0, rng);
            played.push(item.key);
            turns.push(turnFor(level, item.picture, turns, rng));
          }
          const boards = turns.map((t) => t.target.map((letter, i) => (isGiven(t, i) ? letter : '_')).join(''));
          expect(new Set(boards).size, `${key} ${pack}`).toBe(level.turns);
        }
      }
    }
  });

  it('always give the left half on levels 1 and 2', () => {
    for (const key of ['mirror-blocks:1', 'mirror-blocks:2']) {
      const level = MIRROR_LEVELS[key];
      for (const picture of PACKS.flatMap((pack) => picturesFor(level, pack))) {
        const first = turnFor(level, picture, [], () => 0);
        expect([first.fromRight, turnFor(level, picture, [first], () => 0).fromRight]).toEqual([false, false]);
      }
    }
  });

  it('turns every picture on the water so that it can be seen to be turned', () => {
    const level = MIRROR_LEVELS['mirror-blocks:4'];
    for (const pack of PACKS) {
      for (const picture of picturesFor(level, pack)) {
        const drawn = makeTurn(level, picture);
        const turned = makeTurn(level, picture, false, true);
        const differ = drawn.target.filter((letter, i) => letter !== turned.target[i]).length;
        expect(differ, picture.id).toBeGreaterThanOrEqual(8);
        expect(toPlace(turned)).toBe(toPlace(drawn));
      }
    }
  });
});

describe('a finger that slides', () => {
  const grid: Grid = { size: 8, cell: 80, left: 100, top: 100 };
  /** The middle of a place. */
  const at = (col: number, row: number) => ({ x: 140 + col * 80, y: 140 + row * 80 });
  const turn = makeTurn(MIRROR_LEVELS['mirror-blocks:3'], picturesFor(MIRROR_LEVELS['mirror-blocks:3'], 'animals')[0]);

  it('passes every place on its way, also in one fast move', () => {
    expect(crossed(grid, at(0, 2), at(7, 2))).toEqual([16, 17, 18, 19, 20, 21, 22, 23]);
    expect(crossed(grid, at(3, 7), at(3, 0))).toEqual([59, 51, 43, 35, 27, 19, 11, 3]);
    // Corner to corner, and not the places beside the corners.
    expect(crossed(grid, at(0, 0), at(3, 3))).toEqual([0, 9, 18, 27]);
    // A little off the middle of a row is still that row.
    expect(crossed(grid, { x: 140, y: 168 }, { x: 380, y: 168 })).toEqual([0, 1, 2, 3]);
  });

  it('counts only the middle of a place, so that a corner is not a place passed', () => {
    const corner = (dx: number, dy: number) => ({ x: 140 + dx * 80, y: 140 + dy * 80 });
    expect(coreAt(grid, corner(0.3, 0.4))).toBe(0);
    expect(coreAt(grid, corner(0.45, 0.45))).toBeNull();
    // Just off the diagonal, through the corner: the place beside it is not touched.
    expect(crossed(grid, { x: 148, y: 140 }, { x: 228, y: 220 })).toEqual([0, 9]);
  });

  it('is nowhere beyond the board, and goes on when it comes back', () => {
    expect(coreAt(grid, { x: 90, y: 140 })).toBeNull();
    expect(coreAt(grid, { x: 140, y: 745 })).toBeNull();
    expect(crossed(grid, at(6, 0), { x: 900, y: 140 })).toEqual([6, 7]);
  });

  /** Four places of the child's side, side by side. */
  const [p0, p1, p2, p3] = turn.target.flatMap((_, i) => (isGiven(turn, i) ? [] : [i]));
  const strokeOver = (built: Built, places: number[], colour = 'e') => {
    const stroke = startStroke(colour);
    places.forEach((i) => paint(turn, built, stroke, i));
    return stroke;
  };
  const blocks = (built: Built) => [...built].sort((a, b) => a[0] - b[0]);

  it('puts blocks in when its second place has none of the picked colour', () => {
    const built: Built = new Map([[p1, 'w']]);
    strokeOver(built, [p0, p1]);
    expect(blocks(built)).toEqual([
      [p0, 'e'],
      [p1, 'e'],
    ]);
  });

  it('goes on from a block that is there, and takes away when the second place has one too', () => {
    const built: Built = new Map([[p0, 'e']]);
    strokeOver(built, [p0, p1, p2]);
    expect([...built.keys()].sort((a, b) => a - b)).toEqual([p0, p1, p2]);
    strokeOver(built, [p1, p2]);
    expect([...built.keys()]).toEqual([p0]);
    // From an empty place into a block: both go, the one it had just put in too.
    strokeOver(built, [p3, p0]);
    expect(built.size).toBe(0);
  });

  it('is taken back if a resting hand made it, which is a place or two', () => {
    const built: Built = new Map([[p1, 'w']]);
    const short = strokeOver(built, [p0, p1]);
    takeBack(built, short);
    expect(blocks(built)).toEqual([[p1, 'w']]);
    const long = strokeOver(built, [p0, p1, p2]);
    expect(takeBack(built, long)).toEqual([]);
    expect(built.size).toBe(3);
  });

  it('changes a place once in a stroke, and never the given side', () => {
    const built: Built = new Map();
    const stroke = strokeOver(built, [p0]);
    built.delete(p0);
    expect(paint(turn, built, stroke, p0)).toEqual([]);
    expect(paint(turn, built, stroke, 0)).toEqual([]);
    expect(built.size).toBe(0);
  });
});

describe('what Mirror Blocks says', () => {
  it('has one text for each key', () => {
    const lines = mirrorLines().lines;
    expect(new Set(lines.map((l) => l.key)).size).toBe(lines.length);
    expect(nameLine('An owl!')).toEqual({ key: 'mirror-is-owl', text: 'An owl!' });
    expect(nameLine('A twinkling star!').key).toBe('mirror-is-twinkling-star');
    for (const p of PICTURES) expect(lines).toContainEqual(nameLine(p.name));
  });
});

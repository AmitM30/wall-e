/**
 * The rules of Mirror Blocks: what each level asks, which pictures its turns are, and what
 * a fold finds. Nothing here knows about the screen.
 *
 * A board is a square of `size` by `size` places, counted row by row. A turn gives a child
 * the blocks on the given side of the mirror; every other place is theirs to fill or leave.
 */

import { pickItem, type RatedItem } from '../../core/elo';
import { PICTURES, wholeRows, type Mirror, type Pack, type Picture } from './pictures';

/** What helps a child before they have missed: the shape to trace, the twin of a block they touch, or nothing. */
export type Guide = 'outline' | 'twin' | 'none';

export interface MirrorLevel {
  /** Pictures in the level. */
  turns: number;
  mirror: Mirror;
  size: number;
  /** Whether the child picks a colour from a tray. */
  tray: boolean;
  guide: Guide;
  skillId: string;
  /** The rating of its easiest picture. Each block to place adds a little. */
  base: number;
}

/** By the key a level has in the catalogue. */
export const MIRROR_LEVELS: Record<string, MirrorLevel> = {
  'mirror-blocks:1': { turns: 6, mirror: 'upright', size: 6, tray: false, guide: 'outline', skillId: 'symmetry-line', base: 700 },
  'mirror-blocks:2': { turns: 6, mirror: 'upright', size: 6, tray: false, guide: 'twin', skillId: 'symmetry-line', base: 820 },
  'mirror-blocks:3': { turns: 6, mirror: 'upright', size: 8, tray: true, guide: 'none', skillId: 'symmetry-colour', base: 850 },
  'mirror-blocks:4': { turns: 6, mirror: 'flat', size: 8, tray: true, guide: 'none', skillId: 'symmetry-colour', base: 930 },
  // Three times the blocks of the others to place, so half as many pictures.
  'mirror-blocks:5': { turns: 3, mirror: 'two', size: 10, tray: true, guide: 'none', skillId: 'symmetry-two', base: 850 },
};

/** The pictures a level can ask, of one pack. */
export function picturesFor(level: MirrorLevel, pack: Pack): Picture[] {
  return PICTURES.filter(
    (pic) => pic.pack === pack && pic.mirror === level.mirror && wholeRows(pic).length === level.size,
  );
}

/** One turn of a level: its picture, and which way round it comes. */
export interface Turn {
  picture: Picture;
  /** The letters of the whole picture, place by place; '.' for none. */
  target: string[];
  size: number;
  mirror: Mirror;
  /** Only ever true of an upright mirror: the right half is given, not the left. */
  fromRight: boolean;
  /** Only ever true of a flat mirror: the picture is turned left to right. */
  turned: boolean;
}

export function makeTurn(level: MirrorLevel, picture: Picture, fromRight = false, turned = false): Turn {
  const over = turned && level.mirror === 'flat';
  const target = wholeRows(picture).flatMap((row) => (over ? [...row].reverse() : [...row]));
  const right = fromRight && level.mirror === 'upright';
  return { picture, target, size: level.size, mirror: level.mirror, fromRight: right, turned: over };
}

/**
 * The turn for a picture, after those already played in this level. From level 3 on a picture
 * that comes again comes the other way: with the other half given, or on a flat mirror turned
 * left to right.
 */
export function turnFor(level: MirrorLevel, picture: Picture, earlier: Turn[], rng: () => number = Math.random): Turn {
  const last = earlier.filter((t) => t.picture === picture).pop();
  if (level.mirror === 'flat') return makeTurn(level, picture, false, last ? !last.turned : false);
  // Levels 1 and 2 always give the left half, from level 3 either may be.
  const either = level.guide === 'none' && level.mirror === 'upright';
  return makeTurn(level, picture, either && (last ? !last.fromRight : rng() < 0.5));
}

export const rowOf = (turn: Turn, i: number): number => Math.floor(i / turn.size);
export const colOf = (turn: Turn, i: number): number => i % turn.size;

/** Whether a place is on the side the child is given. */
export function isGiven(turn: Turn, i: number): boolean {
  const half = turn.size / 2;
  const top = rowOf(turn, i) < half;
  const near = turn.fromRight ? colOf(turn, i) >= half : colOf(turn, i) < half;
  if (turn.mirror === 'upright') return near;
  return turn.mirror === 'flat' ? top : top && near;
}

/** The places a block mirrors to: one with one mirror, three with two. */
export function twins(turn: Turn, i: number): number[] {
  const n = turn.size;
  const r = rowOf(turn, i);
  const c = colOf(turn, i);
  const across = r * n + (n - 1 - c);
  const down = (n - 1 - r) * n + c;
  if (turn.mirror === 'upright') return [across];
  if (turn.mirror === 'flat') return [down];
  return [across, down, (n - 1 - r) * n + (n - 1 - c)];
}

/** How many blocks a child has to place. */
export const toPlace = (turn: Turn): number => turn.target.filter((letter, i) => letter !== '.' && !isGiven(turn, i)).length;

/** The colours of a picture, in the order they are met on the given side. The tray shows these. */
export function coloursOf(turn: Turn): string[] {
  return [...new Set(turn.target.filter((letter, i) => letter !== '.' && isGiven(turn, i)))];
}

/** The child's blocks: the letter on each place they have filled. */
export type Built = Map<number, string>;

/** A tap on a place: a block of this colour goes in, one of the same colour comes out, another is repainted. */
export function tapPlace(turn: Turn, built: Built, i: number, colour: string): void {
  if (isGiven(turn, i)) return;
  if (built.get(i) === colour) built.delete(i);
  else built.set(i, colour);
}

/** What a fold finds on the child's side: the blocks that click, and the places that wobble. */
export interface Fold {
  matches: number[];
  /** A block where there should be none, or of the wrong colour. */
  wrong: number[];
  /** A twin that should be there and is not. */
  missing: number[];
}

export function fold(turn: Turn, built: Built): Fold {
  const found: Fold = { matches: [], wrong: [], missing: [] };
  turn.target.forEach((want, i) => {
    if (isGiven(turn, i)) return;
    const have = built.get(i);
    if (have === want) found.matches.push(i);
    else if (have !== undefined) found.wrong.push(i);
    else if (want !== '.') found.missing.push(i);
  });
  return found;
}

export const isWhole = (found: Fold): boolean => found.wrong.length === 0 && found.missing.length === 0;

// ------------------------------------------------------------------ which picture

export interface MirrorItem extends RatedItem {
  picture: Picture;
}

/** A level's pictures as rated items: more blocks and more colours are harder. */
export function itemsFor(key: string, pack: Pack): MirrorItem[] {
  const level = MIRROR_LEVELS[key];
  return picturesFor(level, pack).map((picture) => {
    const turn = makeTurn(level, picture);
    const colours = level.tray ? coloursOf(turn).length - 1 : 0;
    return { key: `${key}:${picture.id}`, picture, difficulty: level.base + 10 * toPlace(turn) + 30 * colours };
  });
}

/**
 * The next picture: near the child's rating, and none again until all have had a turn.
 * A child who has never tried the skill starts with the easiest there is.
 */
export function nextPicture(
  items: MirrorItem[],
  theta: number,
  played: string[],
  isNew: boolean,
  rng: () => number = Math.random,
): MirrorItem {
  if (isNew && played.length === 0) return items.reduce((a, b) => (b.difficulty < a.difficulty ? b : a));
  // What has been played since every picture last had its turn. The last one never comes straight back.
  const round = played.slice(played.length - (played.length % items.length));
  const recent = round.length > 0 ? round : played.slice(-1);
  return pickItem(theta, items, recent, rng);
}

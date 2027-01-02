/**
 * A finger that slides over the board paints. This is what it passes through, and what it
 * does there. Nothing here knows about Phaser, so that it can be tested without it.
 */

import { isGiven, type Built, type Turn } from './levels';

export interface Grid {
  size: number;
  cell: number;
  left: number;
  top: number;
}

interface Point {
  x: number;
  y: number;
}

/**
 * How much of a place counts: its middle, as far as a diamond of this many places from the
 * centre. A finger that slides through a corner, or jitters along an edge, does not paint
 * the places beside its way.
 */
const CORE = 0.75;

/** The place whose middle a point is in, or null. Beyond the board there is none. */
export function coreAt({ size, cell, left, top }: Grid, { x, y }: Point): number | null {
  const col = Math.floor((x - left) / cell);
  const row = Math.floor((y - top) / cell);
  if (col < 0 || row < 0 || col >= size || row >= size) return null;
  const off = Math.abs((x - left) / cell - col - 0.5) + Math.abs((y - top) / cell - row - 0.5);
  return off <= CORE ? row * size + col : null;
}

/** Every place a finger passes on its way from one point to another, in order, so that a fast one leaves no gap. */
export function crossed(grid: Grid, from: Point, to: Point): number[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (grid.cell / 8)));
  const places: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const at = coreAt(grid, { x: from.x + ((to.x - from.x) * k) / steps, y: from.y + ((to.y - from.y) * k) / steps });
    if (at !== null && places[places.length - 1] !== at) places.push(at);
  }
  return places;
}

/** What one stroke does all the way along: put blocks of a colour in, or take blocks out. */
export interface Stroke {
  /** Null until it has reached its second place, which decides. */
  erases: boolean | null;
  colour: string;
  /** The places it has been in, in order, each with what was there before. Each changes once. */
  seen: Map<number, string | undefined>;
}

export const startStroke = (colour: string): Stroke => ({ erases: null, colour, seen: new Map() });

/**
 * The stroke comes to a place. Returns the places that changed. The given side never does.
 *
 * The second place decides, so that a slide may go on from a block that is there already: with
 * a block of the picked colour there the stroke takes away, and otherwise it puts in. Until
 * then the first place has its block, as a drag of a colour to one place should.
 */
export function paint(turn: Turn, built: Built, stroke: Stroke, i: number): number[] {
  if (isGiven(turn, i) || stroke.seen.has(i)) return [];
  const second = stroke.seen.size === 1;
  stroke.seen.set(i, built.get(i));
  const changed: number[] = [];
  if (second) {
    stroke.erases = built.get(i) === stroke.colour;
    const [first] = stroke.seen.keys();
    if (stroke.erases && built.delete(first)) changed.push(first);
  }
  if (stroke.erases) {
    if (built.delete(i)) changed.push(i);
  } else if (built.get(i) !== stroke.colour) {
    built.set(i, stroke.colour);
    changed.push(i);
  }
  return changed;
}

/**
 * A hand that rests and shifts makes a stroke of a place or two. One that has gone no further
 * is taken back. Returns the places that changed.
 */
export function takeBack(built: Built, stroke: Stroke): number[] {
  if (stroke.seen.size > 2) return [];
  for (const [i, before] of stroke.seen) {
    if (before === undefined) built.delete(i);
    else built.set(i, before);
  }
  return [...stroke.seen.keys()];
}

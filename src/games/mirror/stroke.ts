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
  erases: boolean;
  colour: string;
  /** The places it has been in. Each changes once. */
  seen: Set<number>;
}

/**
 * The first place decides: one with a block of the picked colour makes the stroke take away.
 * Not on the block the child put in last: a slide that goes on from there goes on putting.
 */
export function startStroke(built: Built, first: number, colour: string, lastPut: number | null = null): Stroke {
  return { erases: built.get(first) === colour && first !== lastPut, colour, seen: new Set() };
}

/** The stroke comes to a place. Says whether anything changed there. The given side never does. */
export function paint(turn: Turn, built: Built, stroke: Stroke, i: number): boolean {
  if (isGiven(turn, i) || stroke.seen.has(i)) return false;
  stroke.seen.add(i);
  if (stroke.erases) return built.delete(i);
  if (built.get(i) === stroke.colour) return false;
  built.set(i, stroke.colour);
  return true;
}

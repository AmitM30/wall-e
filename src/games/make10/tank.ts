/** One block's place in a tank. Column 0 is the left one, row 0 the bottom one. */
export interface TankPlace {
  col: number;
  row: number;
}

/**
 * The places of a tank in the order they fill, from the bottom row up. There are exactly
 * as many as its target, so a full tank is the answer. Up to five stand in one column;
 * more go two wide, and an odd one stands alone on top.
 */
export function tankPlaces(target: number): TankPlace[] {
  const cols = target > 5 ? 2 : 1;
  return Array.from({ length: target }, (_, i) => ({ col: i % cols, row: Math.floor(i / cols) }));
}

/** One block's place in a tank. Column 0 is the left one, row 0 the bottom one. */
export interface TankPlace {
  col: number;
  row: number;
}

/** A tank holds no more than this. */
const TEN = 10;

/** A rocket for more than ten has two tanks of ten, side by side: a full one and one to fill. */
export const twoTanks = (target: number): boolean => target > TEN;

/**
 * The places of a tank in the order they fill, from the bottom row up. There are exactly
 * as many as its target, so a full tank is the answer. Up to five stand in one column;
 * more go two wide, and an odd one stands alone on top. Of two tanks, the left one comes
 * first, and its columns are 0 and 1, so that the places fill on from left to right.
 */
export function tankPlaces(target: number): TankPlace[] {
  if (twoTanks(target)) {
    const ten = tankPlaces(TEN);
    return [...ten, ...ten.map(({ col, row }) => ({ col: col + 2, row }))];
  }
  const cols = target > 5 ? 2 : 1;
  return Array.from({ length: target }, (_, i) => ({ col: i % cols, row: Math.floor(i / cols) }));
}

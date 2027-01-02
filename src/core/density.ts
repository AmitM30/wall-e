/**
 * How sharp to draw. The game is laid out on W by H design pixels and stretched to fill the screen,
 * so the canvas needs as many pixels as it covers. Pure.
 */

/** The most canvas pixels to one design pixel. Lower it if a slow iPad cannot keep up. */
export const MAX_DENSITY = 3;

/**
 * Screen pixels to one design pixel of a game that fills the screen in landscape, rounded up to the
 * next quarter, between 1 and MAX_DENSITY. Measured from the screen, not the window: a window made
 * larger later stays sharp. iPadOS gives the screen's sizes the same way however the iPad is held,
 * so the longer side is taken as the width.
 */
export function densityFor(screenW: number, screenH: number, pixelRatio: number): number {
  const scale = Math.min(Math.max(screenW, screenH) / 1024, Math.min(screenW, screenH) / 768);
  // A hair off, so that a sum that should be exact does not go up a whole quarter.
  const quarters = Math.ceil(scale * (pixelRatio || 1) * 4 - 1e-6) / 4;
  // Nothing to measure (0, or no number at all) gives 1.
  return Math.min(MAX_DENSITY, Math.max(1, quarters || 1));
}

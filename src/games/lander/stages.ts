/**
 * The missions bring one idea at a time, and a stage is how far they have come:
 * 1 feel it, 2 gravity pulls, 3 push against pull, 4 measure it, 5 work it out.
 * Whatever the Lander shows or says asks `shownAt` first, so that nothing turns up
 * before the mission that teaches it.
 */
export type Stage = 1 | 2 | 3 | 4 | 5;

export interface Shown {
  /** Gravity's pull, as an arrow on the lander. */
  pull: boolean;
  /** The engine's push, as an arrow beside it. */
  push: boolean;
  /** Height and speed as numbers. Before that, speed is a bar. */
  numbers: boolean;
  /** How strong the push and the pull are, in newtons. */
  newtons: boolean;
  /** Net force and the sums, and with them the words thrust, weight and mass. */
  sums: boolean;
}

export const shownAt = (stage: Stage): Shown => ({
  pull: stage >= 2,
  push: stage >= 3,
  numbers: stage >= 4,
  newtons: stage >= 4,
  sums: stage >= 5,
});

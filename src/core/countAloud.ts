/**
 * Counting things out loud, showing each as it is said, so that what is on screen and what
 * is heard never come apart.
 */

import { sayThrough, type Line } from './voice';

export interface CountPace {
  /** The least time from one to the next, in ms. A slower voice makes it longer, and it stays longer. */
  beat: number;
  /** Waits by the clock of the game. */
  pause(ms: number): Promise<void>;
  /** Whether the count is still wanted. Asked before each one. */
  alive(): boolean;
}

/** `show(i)` is called as line `i` is said. The next waits until it has been said. */
export async function countAloud(lines: Line[], show: (i: number) => void, { beat, pause, alive }: CountPace): Promise<void> {
  for (const [i, line] of lines.entries()) {
    if (!alive()) return;
    show(i);
    const [took] = await Promise.all([sayThrough(line), pause(beat)]);
    beat = Math.max(beat, took);
  }
}

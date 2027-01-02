import type { LineGroup } from '../../core/endLines';
import type { Line } from '../../core/voice';

/** Everything Push and Roll says itself: one line as a level starts, its one new idea. */

export const START_LINES: Record<string, Line> = {
  'push-roll:1': { key: 'push-farther', text: 'A bigger push goes farther.' },
  'push-roll:2': { key: 'push-friction', text: 'Rough ground slows you down sooner. That is friction.' },
  'push-roll:3': { key: 'push-heavy', text: 'A heavy cart needs a bigger push.' },
  'push-roll:4': { key: 'push-slope', text: 'From higher up the slope, the cart gets more speed.' },
  'push-roll:5': { key: 'push-together', text: 'Down the slope, over the sand, onto the pad.' },
};

export const pushRollLines = (): LineGroup => ({ title: 'Push and Roll', lines: Object.values(START_LINES) });

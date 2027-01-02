import type { LineGroup } from '../../core/endLines';
import type { Line } from '../../core/voice';

/**
 * Everything Pattern Path says. The numbers have the keys that Make 10 gave them, so that one
 * recording serves both games; they are listed there.
 */

const PATTERN: Line = { key: 'pattern-start', text: 'This road makes a pattern.' };
const NEXT: Line = { key: 'pattern-next', text: 'What comes next?' };
const MISSING: Line = { key: 'pattern-missing', text: 'What is missing?' };
const LOOK: Line = { key: 'pattern-look', text: 'Look for the part that comes again.' };
const TALLER: Line = { key: 'pattern-taller', text: 'The stacks get taller.' };
const SHORTER: Line = { key: 'pattern-shorter', text: 'The stacks get shorter.' };
const COUNT: Line = { key: 'pattern-count', text: 'Count the blocks in each stack.' };

export const number = (n: number): Line => ({ key: `number-${n}`, text: `${n}.` });

/** What is asked, on a road with its gap at the end or further back; the first road of a level says what it is. */
export function askLines(atEnd: boolean, first: boolean): Line[] {
  return [...(first ? [PATTERN] : []), atEnd ? NEXT : MISSING];
}

/** The help after two misses on a road with a part that repeats. */
export const lookLines = (): Line[] => [LOOK];

/** The help after two misses on stacks that grow or shrink: which way, then each one is counted. */
export const stackLines = (step: number): Line[] => [step > 0 ? TALLER : SHORTER, COUNT];

/**
 * About how long the voice takes over these lines: a start, then each word. An estimate, to limit
 * the wait for the voice: Safari does not reliably say when it has finished speaking.
 */
export const speechMs = (lines: Line[]): number => 1000 + lines.map((l) => l.text).join(' ').split(' ').length * 450;

export const patternLines = (): LineGroup => ({
  title: 'Pattern Path',
  lines: [PATTERN, NEXT, MISSING, LOOK, TALLER, SHORTER, COUNT],
});

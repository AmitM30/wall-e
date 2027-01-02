import type { LineGroup } from '../../core/endLines';
import type { Line } from '../../core/voice';
import { LEVELS, questions, type Question } from './questions';

/**
 * Everything Moon Hopper says. Numbers and number sentences have the keys Make 10 uses, so
 * that one recording does for both.
 */

export const number = (n: number): Line => ({ key: `number-${n}`, text: `${n}.` });
export const COUNT: Line = { key: 'count-with-me', text: 'Count with me.' };

const on = (n: number): Line => ({ key: `on-${n}`, text: `You are on ${n}.` });
const more = (n: number): Line => ({ key: `hop-more-${n}`, text: `Hop ${n} more.` });
const back = (n: number): Line => ({ key: `hop-back-${n}`, text: `Hop ${n} back.` });

/** What is asked, said as a turn starts and again whenever the astronaut is tapped. */
export function taskLines(q: Question): Line[] {
  switch (q.kind) {
    case 'to':
      return [{ key: `hop-to-${q.from}`, text: `Hop to ${q.from}.` }];
    case 'after':
      return [{ key: `hop-after-${q.from}`, text: `Hop to the number after ${q.from}.` }];
    case 'before':
      return [{ key: `hop-before-${q.from}`, text: `Hop to the number before ${q.from}.` }];
    case 'on':
      return [on(q.from), more(q.hops)];
    case 'back':
      return [on(q.from), back(q.hops)];
  }
}

/** The number sentence of a turn that has one, once the astronaut has landed on the right tile. */
export function sentenceLine(q: Question): Line | null {
  if (q.kind === 'on') return { key: `make-${q.from}-${q.hops}-${q.answer}`, text: `${q.from} and ${q.hops} make ${q.answer}.` };
  if (q.kind === 'back') return { key: `take-${q.from}-${q.hops}`, text: `${q.from} take away ${q.hops} leaves ${q.answer}.` };
  return null;
}

const ascending = (lines: Line[]): Line[] => [...new Map(lines.map((l) => [l.key, l])).values()];

/** All there is to record, in the order worth recording. */
export function moonHopperLines(): LineGroup[] {
  const all = Object.keys(LEVELS).flatMap(questions);
  return [
    {
      title: 'Moon Hopper, numbers and what is asked',
      lines: ascending([...Array.from({ length: 21 }, (_, n) => number(n)), COUNT, ...all.flatMap(taskLines)]),
    },
    { title: 'Moon Hopper, the number sentences', lines: ascending(all.flatMap((q) => sentenceLine(q) ?? [])) },
  ];
}

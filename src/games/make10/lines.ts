import type { LineGroup } from '../../core/endLines';
import type { Line } from '../../core/voice';
import { possibleOptions, type BondItem } from './items';
import { MAKE10_LEVELS, levelItems } from './levels';

/**
 * Everything Make 10 says, as lines a parent can record one at a time.
 * A key never has two texts, and every line is in one of the groups below (see games/allLines.ts).
 */

const FILL: Line = { key: 'fill-rocket', text: 'Fill the rocket.' };
const TOO_MANY: Line = { key: 'too-many', text: 'Too many!' };
const NOT_FULL: Line = { key: 'not-full', text: 'Not full yet.' };
const COUNT: Line = { key: 'count-spaces', text: 'Count the empty spaces.' };

const have = (n: number): Line => ({ key: `have-${n}`, text: `We have ${n}.` });
const number = (n: number): Line => ({ key: `number-${n}`, text: `${n}.` });
const howMany = (target: number): Line => ({ key: `how-many-${target}`, text: `How many more to make ${target}?` });

/** When a rocket arrives; the first of a level also says what to do. */
export function roundLines(item: BondItem, first: boolean): Line[] {
  return first ? [FILL, have(item.have), howMany(item.target)] : [number(item.have), howMany(item.target)];
}

/** One text, right or wrong: "4 and 3 make 7." fills one rocket and is too many for another. */
function sum(item: BondItem, n: number): Line {
  const total = item.have + n;
  return { key: `make-${item.have}-${n}-${total}`, text: `${item.have} and ${n} make ${total}.` };
}

/**
 * When a stack of `n` is in the tank: the number sentence, and what is wrong with it if it
 * does not fit. If it fits, the chime says so.
 */
export function sumLines(item: BondItem, n: number): Line[] {
  if (n === item.need) return [sum(item, n)];
  return [sum(item, n), n > item.need ? TOO_MANY : NOT_FULL];
}

/** The worked example after two misses. */
export function countLines(need: number): Line[] {
  return [COUNT, ...Array.from({ length: need }, (_, i) => number(i + 1))];
}

/**
 * About how long the voice takes over `countLines`: the sentence, then each number. An estimate,
 * to limit the wait for the voice: Safari does not reliably say when it has finished speaking.
 */
export const countSpeechMs = (need: number): number => 1800 + need * 600;

/**
 * The lines of Make 10 itself, in groups that follow the moments of a game, so that after any
 * of them one voice says all of a moment. `wrong` comes after the lines every game shares:
 * most of its sums are right for another rocket, and so are in the groups before it.
 */
export function make10Lines(): { play: LineGroup[]; wrong: LineGroup } {
  const oneToNine = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const sixToNine = [6, 7, 8, 9];
  const fillable = [5, ...sixToNine, 10];
  // The rockets the levels have, once each though two levels share some. From 1 in the tank upwards.
  const played = new Map(Object.values(MAKE10_LEVELS).flatMap(levelItems).map((i) => [i.key, i]));
  const items = (target: number) => [...played.values()].filter((i) => i.target === target).sort((a, b) => a.have - b.have);
  const right = (target: number) => items(target).map((i) => sum(i, i.need));
  const everySum = fillable.flatMap(items).flatMap((i) => possibleOptions(i).sort((a, b) => a - b).map((n) => sum(i, n)));
  const fillsOne = new Set(fillable.flatMap(right).map((l) => l.key));
  // By key, because two rockets can have the same wrong sum.
  const fillsNone = new Map(everySum.filter((l) => !fillsOne.has(l.key)).map((l) => [l.key, l]));
  return {
    play: [
      { title: 'When a rocket arrives', lines: [FILL, ...fillable.map(howMany), ...oneToNine.map(have), ...oneToNine.map(number)] },
      { title: 'When the stack is right, making 5', lines: right(5) },
      { title: 'When the stack is right, making 6 to 9', lines: sixToNine.flatMap(right) },
      { title: 'When the stack is right, making 10', lines: right(10) },
    ],
    wrong: { title: 'When the stack is wrong', lines: [TOO_MANY, NOT_FULL, COUNT, ...fillsNone.values()] },
  };
}

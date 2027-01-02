import type { RatedItem } from '../../core/elo';

/** What every kind of round is picked by: its rating, its skill, and the one stack that is right. */
export interface RoundItem extends RatedItem {
  /** The places of the rocket's tank. */
  target: number;
  /** The size of the right stack. */
  need: number;
  /** The biggest stack that may be offered. */
  most: number;
  skillId: string;
}

/**
 * A number-bond item: the tank already `have`s some blocks and `need`s the
 * rest to reach `target`. Difficulty is an Elo rating; bigger gaps are harder
 * to see at a glance, and 5 + 5 is easier than its neighbours.
 */
export interface BondItem extends RoundItem {
  have: number;
}

const DIFFICULTY_5: Record<number, number> = { 1: 820, 2: 850, 3: 880, 4: 900 };
const DIFFICULTY_10: Record<number, number> = {
  1: 950,
  2: 990,
  3: 1040,
  4: 1080,
  5: 1040,
  6: 1120,
  7: 1160,
  8: 1200,
  9: 1220,
};

/**
 * Making 20 is a ten and a part: the gaps of making 10, on a rocket a little harder than those.
 * The steps for a gap are very small, so that `pickItem` brings every gap, and not mostly the easy end.
 */
const difficulty20 = (need: number): number => 1090 + (need - 1);

/**
 * Making 6 to 9 lies between making 5 and making 10: a bigger gap is harder, and so is a
 * bigger tank. The steps for a gap are very small, so that `pickItem` brings every gap of a level,
 * and not mostly its easy end.
 */
function difficulty(target: number, need: number): number {
  if (target === 5) return DIFFICULTY_5[need];
  if (target === 10) return DIFFICULTY_10[need];
  if (target === 20) return difficulty20(need);
  return 884 + 20 * (target - 6) + 6 * (need - 1);
}

function skillFor(target: number): string {
  if (target === 5) return 'bonds-5';
  if (target === 10) return 'bonds-10';
  return target === 20 ? 'bonds-20' : 'bonds-6-9';
}

export function bondItems(target: number): BondItem[] {
  const items: BondItem[] = [];
  // No stack has more than 9. With 20 places, ten are full already.
  for (let need = 1; need < target && need <= 9; need++) {
    items.push({
      key: `make${target}:have${target - need}`,
      difficulty: difficulty(target, need),
      target,
      have: target - need,
      need,
      most: Math.min(9, target),
      skillId: skillFor(target),
    });
  }
  return items;
}

/**
 * How far the two wrong stacks are from the right one: both below it, one on each side, or
 * both above. So the right one is not always the middle one, and size alone tells nothing.
 * One of the two is always a near miss, one block out.
 */
const WRONG = [
  [-2, -1],
  [-1, 1],
  [1, 2],
];

/** With a right stack of 2, or one short of the biggest, how much likelier it is to stand in the middle. */
const IN_THE_MIDDLE = 4;

/**
 * The pairs of wrong stacks that there are sizes for, to pick from with equal chance. A level
 * often has a right stack of 1, which is always the smallest (or of the biggest size, always the
 * biggest). So its neighbour stands in the middle more often than chance, or that one place
 * would be right in most rounds.
 */
function wrongPairs({ need, most }: RoundItem): number[][] {
  const fits = (n: number) => n >= 1 && n <= most;
  const pairs = WRONG.map((pair) => pair.map((away) => need + away)).filter((pair) => pair.every(fits));
  if (need !== 2 && need !== most - 1) return pairs;
  return pairs.flatMap((pair) => (pair[0] < need && pair[1] > need ? Array(IN_THE_MIDDLE).fill(pair) : [pair]));
}

/** Every stack `makeOptions` can offer for an item: the voice needs words for each. */
export function possibleOptions(item: RoundItem): number[] {
  return [...new Set([item.need, ...wrongPairs(item).flat()])];
}

/** Three stack sizes to offer: the right one and one of the pairs, in a mixed order. */
export function makeOptions(item: RoundItem, rng: () => number = Math.random): number[] {
  const pairs = wrongPairs(item);
  const options = [item.need, ...pairs[Math.floor(rng() * pairs.length)]];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

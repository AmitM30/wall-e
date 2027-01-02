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
 * Making 6 to 9 lies between making 5 and making 10: a bigger gap is harder, and so is a
 * bigger tank. The steps for a gap are very small, so that `pickItem` brings every gap of a level,
 * and not mostly its easy end.
 */
function difficulty(target: number, need: number): number {
  if (target === 5) return DIFFICULTY_5[need];
  if (target === 10) return DIFFICULTY_10[need];
  return 884 + 20 * (target - 6) + 6 * (need - 1);
}

function skillFor(target: number): string {
  if (target === 5) return 'bonds-5';
  return target === 10 ? 'bonds-10' : 'bonds-6-9';
}

export function bondItems(target: number): BondItem[] {
  const items: BondItem[] = [];
  for (let need = 1; need < target; need++) {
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

/** Wrong stacks for a round. */
const DISTRACTORS = 2;

/** The wrong stacks to choose from: those one block out, and those further out. */
function misses(item: RoundItem): { near: number[]; far: number[] } {
  const fits = (n: number) => n >= 1 && n <= item.most;
  const { need } = item;
  return { near: [need - 1, need + 1].filter(fits), far: [need - 2, need + 2, need + 3, need - 3].filter(fits) };
}

/** Every stack `makeOptions` can offer for an item: the voice needs words for each. */
export function possibleOptions(item: RoundItem): number[] {
  const { near, far } = misses(item);
  return [item.need, ...near, ...(near.length < DISTRACTORS ? far : [])];
}

/**
 * Three stack sizes to offer: the right one plus two near misses.
 * Near misses (one more, one fewer) are what make the choice a real one.
 */
export function makeOptions(item: RoundItem, rng: () => number = Math.random): number[] {
  const { near, far } = misses(item);
  const distractors: number[] = [];
  for (const pool of [near, far]) {
    const shuffled = [...pool].sort(() => rng() - 0.5);
    for (const n of shuffled) if (distractors.length < DISTRACTORS) distractors.push(n);
  }
  const options = [item.need, ...distractors];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

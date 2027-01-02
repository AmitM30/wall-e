import type { RoundItem } from './items';

/**
 * A take-away item: a tank of `target` is full, and `need` blocks have to go.
 * At least one always stays.
 *
 * A bigger tank and a bigger part are harder. The steps are very small, so that `pickItem`
 * brings every part of a tank, and not mostly its easy end.
 */
export function takeItems(target: number): RoundItem[] {
  return Array.from({ length: target - 1 }, (_, i) => ({
    key: `take${target}:keep${target - i - 1}`,
    difficulty: 900 + 8 * (target - 5) + i,
    target,
    need: i + 1,
    most: target - 1,
    skillId: 'take-away-10',
  }));
}

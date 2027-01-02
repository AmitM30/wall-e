import { describe, expect, it } from 'vitest';
import { pickItem } from '../src/core/elo';
import { applyAttempt, newSkillState } from '../src/core/progress';
import { makeOptions } from '../src/games/make10/items';
import { MAKE10_LEVELS, TAKE_LEVELS, launchTargets, levelPlan } from '../src/games/make10/levels';

/** The same numbers in every run, so that no test fails by chance. */
const steady = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/**
 * How often the right stack is the smallest, the middle and the biggest of the three, over many
 * plays of a level by a new child who gets every rocket right. Rockets are picked as the game
 * picks them.
 */
function places(key: string): number[] {
  const rng = steady();
  const plan = levelPlan(key);
  const seen = [0, 0, 0];
  let rounds = 0;
  for (let play = 0; play < 3000; play++) {
    let s = newSkillState('kid', plan.items[0].skillId);
    const played: string[] = [];
    for (const target of launchTargets(plan, rng)) {
      const pool = plan.items.filter((i) => i.target === target);
      const recent = played.filter((k) => pool.some((i) => i.key === k)).slice(-2);
      const item = pickItem(s.theta, pool, recent, rng);
      played.push(item.key);
      s = applyAttempt(s, item.difficulty, true, 1_000_000).next;
      seen[makeOptions(item, rng).sort((a, b) => a - b).indexOf(item.need)]++;
      rounds++;
    }
  }
  return seen.map((n) => n / rounds);
}

/** About half: a child who always takes one size gets no further than with a coin. */
const ABOUT_HALF = 0.52;

describe('the three stacks', () => {
  it('have the right one at the bottom, in the middle or at the top, each as likely where all fit', () => {
    const rng = steady();
    const item = { key: 'x', difficulty: 900, skillId: 'bonds-10', target: 10, need: 5, most: 9 };
    const seen: Record<string, number> = {};
    for (let run = 0; run < 3000; run++) {
      const three = makeOptions(item, rng).sort((a, b) => a - b).join();
      seen[three] = (seen[three] ?? 0) + 1;
    }
    expect(Object.keys(seen).sort()).toEqual(['3,4,5', '4,5,6', '5,6,7']);
    for (const n of Object.values(seen)) expect(Math.abs(n / 3000 - 1 / 3)).toBeLessThan(0.03);
  });

  it.each(Object.keys({ ...MAKE10_LEVELS, ...TAKE_LEVELS }))('give little away on %s: no one size is right much more than half the time', (key) => {
    for (const share of places(key)) expect(share).toBeLessThanOrEqual(ABOUT_HALF);
  });
});

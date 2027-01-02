import { describe, expect, it } from 'vitest';
import { gameById } from '../src/core/catalog';
import { pickItem } from '../src/core/elo';
import { applyAttempt, newSkillState } from '../src/core/progress';
import { skillById } from '../src/core/skills';
import { bondItems, makeOptions, possibleOptions, type BondItem } from '../src/games/make10/items';
import { MAKE10_LEVELS, SESSION_LAUNCHES, launchTargets, levelPlan, notYetAgain } from '../src/games/make10/levels';
import { countLines, roundLines, sumLines } from '../src/games/make10/lines';
import { lineGroups } from '../src/games/allLines';
import { tankPlaces, twoTanks } from '../src/games/make10/tank';

const ITEMS = bondItems(20);
const GAPS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const words = (lines: { text: string }[]) => lines.map((l) => l.text).join(' ');

/** The same numbers in every run, so that no test fails by chance. */
const steady = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** One play of the level by a child who gets every rocket right. Rockets are picked as the game picks them. */
function play(state = newSkillState('kid', 'bonds-20'), rng = steady()) {
  const played: string[] = [];
  const items: BondItem[] = [];
  for (const target of launchTargets(MAKE10_LEVELS['make10:9'], rng)) {
    const pool = ITEMS.filter((i) => i.target === target);
    const item = pickItem(state.theta, pool, notYetAgain(played, pool), rng) as BondItem;
    played.push(item.key);
    items.push(item);
    state = applyAttempt(state, item.difficulty, true, 1_000_000).next;
  }
  return { items, state };
}

describe('the rocket with two tanks', () => {
  it('has ten places in each, and the left tank fills first', () => {
    const places = tankPlaces(20);
    expect(places).toHaveLength(20);
    expect(places.slice(0, 10)).toEqual(tankPlaces(10));
    expect(places.slice(10)).toEqual(tankPlaces(10).map(({ col, row }) => ({ col: col + 2, row })));
    expect([5, 9, 10, 20].map(twoTanks)).toEqual([false, false, false, true]);
  });
});

describe('Make 20', () => {
  it('comes last on the path, and is a filling level with its own skill', () => {
    expect(gameById('make10').levels.at(-1)).toMatchObject({ key: 'make10:9', name: 'Make 20' });
    const plan = levelPlan('make10:9');
    expect(plan.take).toBe(false);
    expect(plan.items).toEqual(ITEMS);
    expect(skillById('bonds-20')).toMatchObject({ name: 'Making 20', prereqs: ['bonds-10'] });
  });

  it('has 11 to 19 in the tanks, so the left one is always full and 9 to 1 are missing', () => {
    expect(ITEMS.map((i) => i.have)).toEqual([19, 18, 17, 16, 15, 14, 13, 12, 11]);
    for (const i of ITEMS) {
      expect(i.key).toBe(`make20:have${i.have}`);
      expect(i).toMatchObject({ target: 20, need: 20 - i.have, most: 9, skillId: 'bonds-20' });
    }
  });

  it('offers three stacks of 1 to 9 for every item, with exactly one right', () => {
    const rng = steady();
    for (const item of ITEMS) {
      for (let run = 0; run < 200; run++) {
        const options = makeOptions(item, rng);
        expect(new Set(options).size).toBe(3);
        expect(options).toContain(item.need);
        for (const n of options) expect(n >= 1 && n <= 9).toBe(true);
      }
    }
  });

  it('is rated a little above making 10, and each gap a little above the one before', () => {
    const average = (items: { difficulty: number }[]) => items.reduce((a, i) => a + i.difficulty, 0) / items.length;
    expect(average(ITEMS)).toBeGreaterThan(average(bondItems(10)));
    ITEMS.forEach((i, at) => at > 0 && expect(i.difficulty).toBeGreaterThan(ITEMS[at - 1].difficulty));
  });

  it('brings every gap in a fair share of first plays, 16 + 4 = 20 often, and no rocket twice', () => {
    const rng = steady();
    const plays = 20_000;
    const seen: Record<number, number> = {};
    for (let run = 0; run < plays; run++) {
      const { items } = play(undefined, rng);
      expect(new Set(items.map((i) => i.key)).size).toBe(SESSION_LAUNCHES);
      for (const i of items) seen[i.need] = (seen[i.need] ?? 0) + 1;
    }
    // Six of the nine gaps come in a play, so two plays in three is an even share.
    for (const need of GAPS) expect(seen[need] / plays, `a gap of ${need}`).toBeGreaterThan(0.45);
    expect(seen[4] / plays).toBeGreaterThan(0.6);
  });

  it('can be mastered in two clean plays, and not in one', () => {
    const rng = steady(7);
    const first = play(undefined, rng);
    expect(first.state.state).not.toBe('mastered');
    expect(play(first.state, rng).state.state).toBe('mastered');
  });
});

describe('what a Make 20 round says', () => {
  const item = ITEMS.find((i) => i.have === 16)!;

  it('says the ten and the part, asks for 20, and says the sum of the stack', () => {
    expect(words(roundLines(item, true))).toBe('Fill the rocket. 10 and 6 make 16. How many more to make 20?');
    expect(words(roundLines(item, false))).toBe('10 and 6 make 16. How many more to make 20?');
    expect(words(sumLines(item, 4))).toBe('16 and 4 make 20.');
    expect(words(sumLines(item, 5))).toBe('16 and 5 make 21. Too many!');
    expect(words(sumLines(item, 3))).toBe('16 and 3 make 19. Not full yet.');
    expect(words(countLines(item.need))).toBe('Count the empty spaces. 1. 2. 3. 4.');
  });

  it('has every line of every stack in the list to record', () => {
    const listed = new Map(lineGroups().flatMap((g) => g.lines).map((l) => [l.key, l.text]));
    for (const i of ITEMS) {
      const said = [...roundLines(i, true), ...roundLines(i, false), ...countLines(i.need), ...possibleOptions(i).flatMap((n) => sumLines(i, n))];
      for (const line of said) expect(listed.get(line.key), line.key).toBe(line.text);
    }
  });
});

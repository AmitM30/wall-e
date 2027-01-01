import { describe, expect, it } from 'vitest';
import { bondItems, makeOptions, possibleOptions } from '../src/games/make10/items';

describe('make-10 items', () => {
  it('covers every bond to 5 and to 10', () => {
    expect(bondItems(5).map((i) => i.have)).toEqual([4, 3, 2, 1]);
    expect(bondItems(10)).toHaveLength(9);
    for (const target of [5, 10] as const) {
      for (const item of bondItems(target)) expect(item.have + item.need).toBe(target);
    }
  });

  it('always offers three different stacks, one of them right', () => {
    for (const target of [5, 10] as const) {
      for (const item of bondItems(target)) {
        for (let run = 0; run < 50; run++) {
          const options = makeOptions(item);
          expect(options).toHaveLength(3);
          expect(new Set(options).size).toBe(3);
          expect(options).toContain(item.need);
          for (const n of options) {
            expect(n).toBeGreaterThanOrEqual(1);
            expect(n).toBeLessThanOrEqual(9);
          }
        }
      }
    }
  });

  it('offers, over many rounds, exactly the stacks that possibleOptions names', () => {
    // The same numbers in every run, so that this never fails by chance.
    let seed = 1;
    const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const item of [...bondItems(5), ...bondItems(10)]) {
      const offered = new Set(Array.from({ length: 200 }, () => makeOptions(item, rng)).flat());
      expect([...offered].sort(), item.key).toEqual([...possibleOptions(item)].sort());
    }
  });

  it('includes a near miss, so the choice is a real one', () => {
    for (const item of bondItems(10)) {
      const options = makeOptions(item);
      expect(options.some((n) => Math.abs(n - item.need) === 1)).toBe(true);
    }
  });
});

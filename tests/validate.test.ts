import { describe, expect, it } from 'vitest';
import { TREAT_MAX } from '../src/core/syncContract';
import { cleanSyncRequest } from '../worker/src/validate';

describe('treats arriving at the sync service', () => {
  const clean = (treats?: unknown) => cleanSyncRequest({ treats }).treats;
  const pizza = { text: 'pizza', given: false };

  it('tidies the text and skips only the treats that make no sense', () => {
    const items = {
      'rocket-pad': { text: `  ${'x'.repeat(200)}`, given: true },
      'fuel-depot': { text: ' pizza \n night ', given: false, extra: 1 },
      empty: { text: '   ', given: false },
      flag: { text: 'pizza', given: 'yes' },
      number: { text: 7, given: false },
      none: null,
      ['k'.repeat(101)]: pizza,
    };
    expect(clean({ items, updatedAt: 5 })).toEqual({
      items: {
        'rocket-pad': { text: 'x'.repeat(TREAT_MAX), given: true },
        'fuel-depot': { text: 'pizza night', given: false },
      },
      updatedAt: 5,
    });
  });

  it('takes an empty record, which is a parent who cleared them all', () => {
    expect(clean({ items: {}, updatedAt: 5 })).toEqual({ items: {}, updatedAt: 5 });
  });

  it('treats a missing or broken record as none', () => {
    const items = { 'rocket-pad': pizza };
    for (const bad of [undefined, null, 'pizza', [], {}, { items }, { items: [], updatedAt: 5 }, { items, updatedAt: 'now' }]) {
      expect(clean(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('keeps at most 50', () => {
    const items = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`b${i}`, pizza]));
    expect(Object.keys(clean({ items, updatedAt: 5 })!.items)).toHaveLength(50);
  });
});

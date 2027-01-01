import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TREATS, TREATS_AT, store } from '../src/core/store';
import { markGiven, setTreat } from '../src/core/treats';

/** What a sync would send now: the treats and when they were last changed. */
const record = async () => (await store.familyState()).treats;
const at = (time: number) => vi.setSystemTime(time);

beforeEach(async () => {
  await store.resetAll();
  vi.useFakeTimers({ toFake: ['Date'] });
  at(1000);
});
afterEach(() => vi.useRealTimers());

describe('when a treat was last changed', () => {
  it('is nothing at all on a device that never had any', async () => {
    expect(await record()).toBeNull();
    // Leaving an empty box, or marking a treat that is not there, writes nothing.
    await setTreat('rocket-pad', '   ');
    await markGiven('rocket-pad', true);
    expect(await record()).toBeNull();
  });

  it('moves with every real change: written, reworded, given, undone', async () => {
    await setTreat('rocket-pad', 'pizza');
    expect(await record()).toEqual({ items: { 'rocket-pad': { text: 'pizza', given: false } }, updatedAt: 1000 });
    at(2000);
    await markGiven('rocket-pad', true);
    expect(await record()).toEqual({ items: { 'rocket-pad': { text: 'pizza', given: true } }, updatedAt: 2000 });
    at(3000);
    await markGiven('rocket-pad', false);
    expect((await record())?.updatedAt).toBe(3000);
    at(4000);
    await setTreat('rocket-pad', 'movie');
    expect((await record())?.updatedAt).toBe(4000);
  });

  it('stays put when an edit changes nothing', async () => {
    await setTreat('rocket-pad', 'pizza night');
    await markGiven('rocket-pad', true);
    const before = await record();
    at(9000);
    await setTreat('rocket-pad', '  pizza   night ');
    await markGiven('rocket-pad', true);
    await setTreat('fuel-depot', '');
    expect(await record()).toEqual(before);
  });

  it('counts clearing the last treat as a change, so that it reaches the other devices', async () => {
    await setTreat('rocket-pad', 'pizza');
    at(2000);
    await setTreat('rocket-pad', '');
    expect(await record()).toEqual({ items: {}, updatedAt: 2000 });
  });

  it('is later than the version it edits, even when this clock runs behind', async () => {
    await store.set(TREATS, { 'rocket-pad': { text: 'pizza', given: false } });
    await store.set(TREATS_AT, 5000);
    await setTreat('rocket-pad', 'movie');
    expect((await record())?.updatedAt).toBe(5001);
  });

  it('is 1 for treats saved before sync: later than nothing, earlier than any real write', async () => {
    await store.set(TREATS, {});
    expect(await record()).toBeNull();
    const old = { 'rocket-pad': { text: 'pizza', given: false } };
    await store.set(TREATS, old);
    expect(await record()).toEqual({ items: old, updatedAt: 1 });
    await markGiven('rocket-pad', true);
    expect((await record())?.updatedAt).toBe(1000);
  });
});

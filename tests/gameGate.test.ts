/** The rule on a device: what is stored, at the end of a level, through a join, a backup and an erase. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameById } from '../src/core/catalog';
import { endLines } from '../src/core/endLines';
import { gamesFor, gamesForEach, markUnwrapped, openNow } from '../src/core/gameGate';
import { bankStars } from '../src/core/levelEnd';
import { toUnwrap } from '../src/core/newGames';
import { addProfile, editProfile, joinPlayers } from '../src/core/profiles';
import { recordAttempt } from '../src/core/progress';
import { store } from '../src/core/store';

const at = (day: number, hour = 10) => vi.setSystemTime(new Date(2027, 0, day, hour));
const levels = gameById('make10').levels.map((l) => l.key);

/** Plays Make 10's first levels to 3 stars each, and returns what each end brought. */
async function playMake10(childId: string, count: number, from = 0) {
  const ends = [];
  for (const key of levels.slice(from, from + count)) ends.push(await bankStars(childId, key, 3));
  return ends;
}
const keys = async () => Object.keys((await store.exportAll()).kv as object).filter((k) => k.startsWith('games.'));

beforeEach(() => {
  vi.useFakeTimers();
  at(4);
});
afterEach(async () => {
  await store.resetAll();
  vi.useRealTimers();
});

describe('a new game opens the next day', () => {
  it('is said by the level that reaches two thirds, once', async () => {
    const { id } = await addProfile('Comet', 7, 0);
    expect((await gamesFor(id)).open.has('push-roll')).toBe(false);
    const ends = await playMake10(id, 9);
    // Six levels of 3 stars are two thirds of nine.
    expect(ends.map((e) => e.newGame)).toEqual([false, false, false, false, false, true, false, false, false]);
    expect(endLines(ends[5]).at(-1)!.text).toBe('A new game opens tomorrow.');
    expect((await gamesFor(id)).open.has('push-roll')).toBe(false);
    at(4, 23);
    expect((await gamesFor(id)).open.has('push-roll')).toBe(false);
    at(5, 0);
    const morning = await gamesFor(id);
    expect(toUnwrap(morning)).toEqual(['push-roll']);
    await markUnwrapped(id, ['push-roll']);
    expect(toUnwrap(await gamesFor(id))).toEqual([]);
    expect((await gamesFor(id)).open.has('push-roll')).toBe(true);
  });

  it('says tomorrow when the level ends before its last try is written down, as a landing does', async () => {
    const { id } = await addProfile('Comet', 7, 0);
    const attempt = { childId: id, skillId: 'bonds-5', itemKey: '5:1', difficulty: 900, correct: true, firstTry: true, responseMs: 1, gameId: 'make10' };
    await recordAttempt(attempt);
    await playMake10(id, 5);
    at(8);
    expect((await playMake10(id, 1, 5))[0].newGame).toBe(true);
    await recordAttempt(attempt);
    expect((await gamesFor(id)).open.has('push-roll')).toBe(false);
  });

  it('is said only for the game the next one waits for', async () => {
    const { id } = await addProfile('Comet', 9, 0);
    let ends = [];
    for (const { key } of gameById('push-roll').levels) ends.push(await bankStars(id, key, 2));
    expect(ends.filter((e) => e.newGame)).toHaveLength(1);
    // Make 10 reaches two thirds the same day, with Pixel Plotter still to open: nothing more is said.
    ends = await playMake10(id, 6);
    expect(ends.some((e) => e.newGame)).toBe(false);
    expect(await gamesFor(id)).toMatchObject({ next: 'pixel-plotter', tomorrow: true });
  });

  it('says nothing when no game is waiting', async () => {
    const { id } = await addProfile('Comet', 5, 0);
    expect((await playMake10(id, 6)).some((e) => e.newGame)).toBe(false);
  });

  it('keeps a parent\u2019s "Open now" for that child alone, through a change of age', async () => {
    const comet = await addProfile('Comet', 5, 0);
    const nova = await addProfile('Nova', 5, 1);
    await gamesFor(comet.id);
    await openNow(comet.id, 'lander');
    expect(toUnwrap(await gamesFor(comet.id))).toEqual(['push-roll', 'lander']);
    expect((await gamesFor(nova.id)).open.has('lander')).toBe(false);
    await editProfile(comet.id, { age: 4 });
    expect((await gamesFor(comet.id)).open.has('lander')).toBe(true);
  });

  it('asks for several children at once, each with their own stars, age and record', async () => {
    const comet = await addProfile('Comet', 7, 0);
    const nova = await addProfile('Nova', 13, 1);
    await playMake10(comet.id, 6);
    const [a, b] = await gamesForEach([comet.id, nova.id]);
    expect(a).toMatchObject({ next: 'push-roll', tomorrow: true });
    expect([...a.open]).toEqual(['make10']);
    expect(b.open.has('lander')).toBe(true);
    expect(b).toMatchObject({ next: null, tomorrow: false });
    const kv = (await store.exportAll()).kv as Record<string, { promised?: unknown; open: string[] }>;
    expect(kv[`games.${comet.id}`].promised).toBeDefined();
    expect(kv[`games.${nova.id}`]).toMatchObject({ open: ['lander'] });
    expect(kv[`games.${nova.id}`].promised).toBeUndefined();
  });

  it('moves along when two players are joined', async () => {
    const first = await addProfile('Comet', 5, 0);
    at(4, 11);
    const second = await addProfile('Comet', 5, 0);
    await gamesFor(first.id);
    await openNow(second.id, 'lander');
    await joinPlayers(first.id, second.id);
    expect((await gamesFor(second.id)).open.has('lander')).toBe(true);
    expect(await keys()).toEqual([`games.${first.id}`]);
  });

  it('is in the backup, is never sent, and goes with "Erase all progress"', async () => {
    const { id } = await addProfile('Comet', 7, 0);
    await openNow(id, 'push-roll');
    expect(await keys()).toEqual([`games.${id}`]);
    expect(JSON.stringify(await store.outgoing())).not.toContain('push-roll');
    await store.resetAll();
    expect(await keys()).toEqual([]);
  });
});

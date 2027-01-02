import { beforeEach, describe, expect, it } from 'vitest';
import { addProfile, editProfile, joinPlayers, listProfiles, loadActive, setActive, type Profile } from '../src/core/profiles';
import { recordAttempt } from '../src/core/progress';
import { awardStars, getStars } from '../src/core/stars';
import { store } from '../src/core/store';

const saved = () => store.get<Profile[]>('profiles', []);

const player = (id: string, createdAt: number): Profile => ({
  id,
  tag: id.toUpperCase(),
  age: 6,
  avatar: 0,
  createdAt,
  mergedInto: null,
});

beforeEach(() => store.resetAll());

describe('editing a player', () => {
  it('changes the tag, age and character, and keeps the id and all they have earned', async () => {
    const made = await addProfile('Comet', 6, 2);
    const other = await addProfile('Orbit', 11, 1);
    await awardStars(made.id, 'make10:1', 3);
    await recordAttempt({
      childId: made.id,
      skillId: 'bonds-10',
      itemKey: '7+3',
      difficulty: 1000,
      correct: true,
      firstTry: true,
      responseMs: 2000,
      gameId: 'make10',
    });
    const before = { skills: await store.allSkills(), attempts: await store.allAttempts() };

    await editProfile(made.id, { tag: 'Nova', age: 10, avatar: 5 });

    expect(await saved()).toEqual([{ ...made, tag: 'Nova', age: 10, avatar: 5 }, other]);
    expect(await getStars(made.id)).toEqual({ 'make10:1': 3 });
    expect({ skills: await store.allSkills(), attempts: await store.allAttempts() }).toEqual(before);
  });

  it('holds to the same limits as a new player', async () => {
    const { id } = await addProfile('Comet', 6, 2);
    await editProfile(id, { tag: '  <b>The Great   Comet</b>', age: 40, avatar: 23 });
    expect(await saved()).toMatchObject([{ id, tag: 'bThe Great C', age: 14, avatar: 3 }]);
  });

  it('keeps what else is stored with the player, whoever wrote it', async () => {
    await store.set('profiles', [{ ...player('a', 1), later: 'a field of a newer version' }]);
    await editProfile('a', { tag: 'A', age: 10, avatar: 0 });
    expect(await saved()).toEqual([{ ...player('a', 1), age: 10, later: 'a field of a newer version' }]);
  });

  it('changes who they are now if they were joined into another in the meantime', async () => {
    await store.set('profiles', [player('a', 1), player('b', 2)]);
    await joinPlayers('a', 'b');
    await editProfile('b', { tag: 'Comet', age: 10, avatar: 4 });
    expect(await saved()).toEqual([
      { ...player('a', 1), tag: 'Comet', age: 10, avatar: 4 },
      { ...player('b', 2), mergedInto: 'a' },
    ]);
  });

  it('makes nobody of a player who is not there any more', async () => {
    const { id } = await addProfile('Comet', 6, 2);
    await store.resetAll();
    await editProfile(id, { tag: 'Comet', age: 10, avatar: 2 });
    expect(await listProfiles()).toEqual([]);
  });

  it('shows in the one who is playing', async () => {
    const made = await addProfile('Comet', 6, 2);
    setActive(made);
    await editProfile(made.id, { tag: 'Comet', age: 10, avatar: 2 });
    expect(await loadActive()).toEqual({ ...made, age: 10 });
  });
});

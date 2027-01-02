import { beforeEach, describe, expect, it } from 'vitest';
import { foldJoined, joinedPlayers, olderFirst, richerSkill, sameTag } from '../src/core/join';
import { mergeFamily } from '../src/core/merge';
import { addProfile, currentProfile, joinPlayers, listProfiles, loadActive, setActive } from '../src/core/profiles';
import { recordAttempt } from '../src/core/progress';
import { awardStars, familyStars, getStars } from '../src/core/stars';
import { store, type SkillState } from '../src/core/store';
import type { SyncResponse, WireProfile } from '../src/core/syncContract';

/** Made in the order of their letters: "a" is the oldest. */
const player = (id: string, mergedInto: string | null = null): WireProfile => ({
  id,
  tag: id.toUpperCase(),
  age: 6,
  avatar: 0,
  createdAt: id.charCodeAt(0),
  mergedInto,
});

const skill = (childId: string, lastSeen: number, over: Partial<SkillState> = {}): SkillState => ({
  childId,
  skillId: 'bonds-10',
  theta: lastSeen,
  attempts: 4,
  lastSeen,
  nextReview: null,
  reviewStep: 0,
  state: 'practising',
  recent: [1],
  ...over,
});

const play = (childId: string, firstTry = true) =>
  recordAttempt({
    childId,
    skillId: 'bonds-10',
    itemKey: '7+3',
    difficulty: 1000,
    correct: true,
    firstTry,
    responseMs: 2000,
    gameId: 'make10',
  });

const EMPTY: SyncResponse = { profiles: [], stars: {}, skills: [], treats: null };

describe('who a joined player is now', () => {
  it('follows a chain to its end, in whatever order the players come', () => {
    const chain = [player('c', 'b'), player('a'), player('d', 'c'), player('b', 'a'), player('e')];
    const everyoneIsA = new Map([['b', 'a'], ['c', 'a'], ['d', 'a']]);
    expect(joinedPlayers(chain)).toEqual(everyoneIsA);
    expect(joinedPlayers([...chain].reverse())).toEqual(everyoneIsA);
  });

  it('is nobody else for players from before joining existed', () => {
    const { mergedInto, ...old } = player('a');
    expect(joinedPlayers([old, player('b')]).size).toBe(0);
  });

  it('ends even if the saved players point at each other, which they never should', () => {
    expect(joinedPlayers([player('a', 'b'), player('b', 'a')]).size).toBe(2);
  });
});

describe('which player is the older one', () => {
  it('is the one made first, and with equal times the one whose id sorts first', () => {
    const at = (id: string, createdAt: number) => ({ ...player(id), createdAt });
    const order = (...list: WireProfile[]) => list.sort(olderFirst).map((p) => p.id);
    expect(order(at('a', 2), at('b', 1))).toEqual(['b', 'a']);
    expect(order(at('b', 1), at('a', 1))).toEqual(['a', 'b']);
    expect(order(at('a', 1), at('b', 1))).toEqual(['a', 'b']);
  });
});

describe('which copy of a skill is the richer one', () => {
  const here = skill('a', 100, { attempts: 5 });

  it.each([
    ['more tries, though older', 50, 30, true],
    ['fewer tries, though newer', 200, 1, false],
    ['as many tries, newer', 101, 5, true],
    ['as many tries, older', 99, 5, false],
    ['everything the same: the one here stays', 100, 5, false],
  ])('%s', (_name, lastSeen, attempts, takesOther) => {
    const other = skill('a', lastSeen, { attempts });
    expect(richerSkill(here, other)).toBe(takesOther ? other : here);
  });
});

describe('folding joined players', () => {
  const joined = new Map([['b', 'a'], ['c', 'a']]);

  it('keeps the higher stars per level and the richer copy of each skill', () => {
    const before = {
      stars: { b: { x: 3, y: 1 }, a: { x: 1, y: 2 }, c: { z: 2 }, other: { x: 1 } },
      skills: [skill('b', 20), skill('a', 10), skill('c', 15), skill('b', 5, { skillId: 'bonds-5' }), skill('other', 1)],
    };
    const copy = structuredClone(before);
    expect(foldJoined(before, joined)).toEqual({
      stars: { a: { x: 3, y: 2, z: 2 }, other: { x: 1 } },
      skills: [skill('a', 20), skill('a', 5, { skillId: 'bonds-5' }), skill('other', 1)],
    });
    expect(before).toEqual(copy);
  });

  it('keeps the skill with more tries, whichever of the two comes first', () => {
    const rich = skill('b', 10, { attempts: 30 });
    const thin = skill('a', 20, { attempts: 1 });
    for (const skills of [[rich, thin], [thin, rich]]) {
      expect(foldJoined({ stars: {}, skills }, joined).skills).toEqual([{ ...rich, childId: 'a' }]);
    }
  });

  it('hands the same object back when there is nothing to move', () => {
    const state = { stars: { a: { x: 1 } }, skills: [skill('a', 1)] };
    expect(foldJoined(state, joined)).toBe(state);
  });

  it('happens as part of the merge, for what either side still has under the old player', () => {
    const local = { ...EMPTY, profiles: [player('a'), player('b')], stars: { b: { x: 2 } }, skills: [skill('b', 9)] };
    const server = { ...EMPTY, profiles: [player('a'), player('b', 'a')], stars: { a: { x: 1 }, b: { y: 1 } } };
    const { merged, changed } = mergeFamily(local, server);
    expect(merged).toEqual({
      ...EMPTY,
      profiles: [player('a'), player('b', 'a')],
      stars: { a: { x: 2, y: 1 } },
      skills: [skill('a', 9)],
    });
    expect(changed).toBe(true);
    expect(mergeFamily(merged, { ...EMPTY, profiles: server.profiles, stars: { a: { x: 2 } } }).changed).toBe(false);
  });

  it('keeps a join the service has not heard of, and takes the one it does know', () => {
    const local = { ...EMPTY, profiles: [player('a'), player('b'), player('c', 'a')] };
    const answer = (c: WireProfile) => mergeFamily(local, { ...EMPTY, profiles: [c] });
    expect(answer(player('c')).merged.profiles[2].mergedInto).toBe('a');
    expect(answer(player('c')).changed).toBe(false);
    expect(answer(player('c', 'b')).merged.profiles[2].mergedInto).toBe('b');
  });
});

describe('players with the same tag', () => {
  it('are found whatever the case, oldest first', () => {
    const tagged = (id: string, tag: string) => ({ ...player(id), tag });
    const comet = tagged('b', 'Comet');
    const twin = tagged('c', 'comet');
    expect(sameTag([twin, tagged('a', 'Orbit'), comet])).toEqual([comet, twin]);
    expect(sameTag([tagged('a', 'Orbit'), comet])).toEqual([]);
  });
});

describe('joining on this device', () => {
  const saved = () => store.get<WireProfile[]>('profiles', []);

  beforeEach(async () => {
    await store.resetAll();
    await store.set('profiles', [player('b'), player('a'), player('c')]);
  });

  it('joins the newer player into the older one, whichever way round they were picked', async () => {
    await awardStars('a', 'x', 1);
    await awardStars('b', 'x', 3);
    await play('b');
    await joinPlayers('a', 'b');
    expect(await saved()).toEqual([player('b', 'a'), player('a'), player('c')]);
    expect(await listProfiles()).toEqual([player('a'), player('c')]);
    expect(await getStars('a')).toEqual({ x: 3 });
    expect(await familyStars()).toBe(3);
    expect((await store.allSkills()).map((s) => s.childId)).toEqual(['a']);
    expect((await store.allAttempts()).map((a) => a.childId)).toEqual(['a']);
    expect(await store.get('stars.b', null)).toBeNull();
  });

  it('joins who they are now when a pick has been joined in the meantime', async () => {
    await joinPlayers('b', 'c');
    await joinPlayers('c', 'a');
    expect(await saved()).toEqual([player('b', 'a'), player('a'), player('c', 'b')]);
    // Both are the same child by now: nothing to do.
    await joinPlayers('c', 'b');
    expect(await listProfiles()).toEqual([player('a')]);
  });

  it('keeps the joined players in the list when a new player is made', async () => {
    await joinPlayers('a', 'b');
    const made = await addProfile('New', 7, 1);
    expect(await saved()).toEqual([player('b', 'a'), player('a'), player('c'), made]);
  });

  it('goes on as the player they became when the active one was joined', async () => {
    setActive(player('c'));
    await joinPlayers('b', 'c');
    await joinPlayers('a', 'b');
    expect(await loadActive()).toEqual(player('a'));
    expect(currentProfile().id).toBe('a');
  });

  it('lets a game that still runs as the joined player go on with all the child has', async () => {
    await awardStars('b', 'x', 2);
    for (let n = 0; n < 9; n++) await play('b');
    await joinPlayers('a', 'b');

    const award = await awardStars('b', 'y', 3);
    expect(award).toEqual({ before: { x: 2 }, map: { x: 2, y: 3 }, gained: 3, total: 5 });
    // Starting this skill from nothing would leave this try out of the child's nine.
    expect((await play('b')).state).toMatchObject({ childId: 'a', attempts: 10 });
    expect((await store.allSkills()).map((s) => [s.childId, s.attempts])).toEqual([['a', 10]]);
    expect(new Set((await store.allAttempts()).map((a) => a.childId))).toEqual(new Set(['a']));
  });

  it('moves what is found under a joined player later on, and only then reports a change', async () => {
    await joinPlayers('a', 'b');
    expect(await store.foldJoined()).toBe(false);
    await store.set('stars.b', { x: 3 });
    expect(await store.foldJoined()).toBe(true);
    expect(await getStars('a')).toEqual({ x: 3 });
    expect(await store.get('stars.b', null)).toBeNull();
  });
});

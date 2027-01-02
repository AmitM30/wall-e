import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeFamily, stillToSend } from '../src/core/merge';
import { addProfile, changesTo, editProfile, joinPlayers, listProfiles, loadActive, setActive } from '../src/core/profiles';
import { awardStars, getStars } from '../src/core/stars';
import { FAMILY_CODE, UNSENT_PLAYERS, store, withSyncFields, type NewAttempt, type SkillState } from '../src/core/store';
import {
  deleteOnlineCopy,
  familyCode,
  fetchProgress,
  joinFamily,
  lastSyncAt,
  makeFamilyCode,
  randomCode,
  syncNow,
} from '../src/core/sync';
import { getTreats, setTreat } from '../src/core/treats';
import {
  CODE_ALPHABET,
  isFamilyCode,
  type SyncRequest,
  type SyncResponse,
  type WireProfile,
  type WireTreats,
} from '../src/core/syncContract';

const CODE = 'ABCDEFGH';
const EMPTY: SyncResponse = { profiles: [], stars: {}, skills: [], treats: null };

const comet: WireProfile = { id: 'p1', tag: 'Comet', age: 5, avatar: 2, createdAt: 1, mergedInto: null };
const orbit: WireProfile = { id: 'p2', tag: 'Orbit', age: 11, avatar: 1, createdAt: 2, mergedInto: null };

const treats = (text: string, updatedAt: number): WireTreats => ({
  items: { 'rocket-pad': { text, given: false } },
  updatedAt,
});

const skill = (over: Partial<SkillState> = {}): SkillState => ({
  childId: 'p1',
  skillId: 'bonds-10',
  theta: 1000,
  attempts: 4,
  lastSeen: 1000,
  nextReview: null,
  reviewStep: 0,
  state: 'practising',
  recent: [1, 0, 1, 1],
  ...over,
});

const attempt = (n = 0): NewAttempt => ({
  childId: 'p1',
  skillId: 'bonds-10',
  itemKey: `item-${n}`,
  correct: true,
  firstTry: true,
  responseMs: 2000,
  gameId: 'make10',
  ts: 1000 + n,
});

interface Call {
  url: string;
  method: string;
  auth: string;
  body: SyncRequest;
}

/** Stands in for the sync service. `answer` decides what each request gets. */
function fakeService(answer: (call: Call, n: number) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const call: Call = {
      url,
      method: init.method ?? 'GET',
      auth: (init.headers as Record<string, string>).Authorization,
      body: init.body ? (JSON.parse(init.body as string) as SyncRequest) : { ...EMPTY, attempts: [] },
    };
    calls.push(call);
    return answer(call, calls.length);
  });
  return calls;
}

const reply = (body: unknown, status = 200) => Response.json(body, { status });
/** The players the fake family has been told about: the real service keeps them, and answers with all. */
const known = new Map<string, WireProfile>();
const echo = ({ body: { attempts, profiles, ...state } }: Call) => {
  for (const p of profiles) known.set(p.id, p);
  return reply({ ...state, profiles: [...known.values()] });
};
const waiting = () => store.get<string[]>(UNSENT_PLAYERS, []);
const unsynced = async () => (await store.allAttempts()).filter((a) => a.synced === 0).length;

beforeEach(async () => {
  await store.resetAll();
  known.clear();
  vi.stubGlobal('location', { hostname: 'localhost' });
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => vi.unstubAllGlobals());

describe('merging the family into this device', () => {
  it('adds players from other devices and keeps local ones the server did not mention', () => {
    const { merged, changed } = mergeFamily({ ...EMPTY, profiles: [comet] }, { ...EMPTY, profiles: [orbit] });
    expect(merged.profiles).toEqual([comet, orbit]);
    expect(changed).toBe(true);
  });

  it('updates a player it already has instead of copying it', () => {
    const { merged, changed } = mergeFamily(
      { ...EMPTY, profiles: [comet, orbit] },
      { ...EMPTY, profiles: [{ ...comet, age: 6 }] },
    );
    expect(merged.profiles).toEqual([{ ...comet, age: 6 }, orbit]);
    expect(changed).toBe(true);
  });

  it('keeps the higher stars per level, from either side', () => {
    const { merged, changed } = mergeFamily(
      { ...EMPTY, stars: { p1: { a: 3, b: 1 } } },
      { ...EMPTY, stars: { p1: { a: 1, b: 2, c: 1 }, p2: { a: 2 } } },
    );
    expect(merged.stars).toEqual({ p1: { a: 3, b: 2, c: 1 }, p2: { a: 2 } });
    expect(changed).toBe(true);
  });

  it('replaces a skill with as many tries only when the server saw it strictly later', () => {
    const mine = skill({ lastSeen: 1000, theta: 1111 });
    const take = (lastSeen: number) =>
      mergeFamily({ ...EMPTY, skills: [mine] }, { ...EMPTY, skills: [skill({ lastSeen, theta: 900 })] });
    expect(take(999)).toEqual({ merged: { ...EMPTY, skills: [mine] }, changed: false });
    expect(take(1000).changed).toBe(false);
    expect(take(1001).merged.skills[0].theta).toBe(900);
    expect(take(1001).changed).toBe(true);
  });

  it('takes a skill with more tries even if it is older, and keeps it over one with fewer', () => {
    const rich = skill({ attempts: 30, lastSeen: 1000, theta: 1200 });
    const thin = skill({ attempts: 1, lastSeen: 2000, theta: 900 });
    const merge = (mine: SkillState, sent: SkillState) =>
      mergeFamily({ ...EMPTY, skills: [mine] }, { ...EMPTY, skills: [sent] });
    expect(merge(thin, rich)).toEqual({ merged: { ...EMPTY, skills: [rich] }, changed: true });
    expect(merge(rich, thin)).toEqual({ merged: { ...EMPTY, skills: [rich] }, changed: false });
  });

  it('reports no change when the server only repeats what is here, in any field order', () => {
    const local = { profiles: [comet], stars: { p1: { a: 2 } }, skills: [skill()], treats: treats('pizza', 5) };
    const { mergedInto, createdAt, avatar, age, tag, id } = comet;
    const server = {
      profiles: [{ mergedInto, createdAt, avatar, age, tag, id }],
      stars: { p1: { a: 2, b: 0 } },
      skills: [skill()],
      treats: treats('pizza', 5),
    };
    expect(mergeFamily(local, server)).toEqual({ merged: local, changed: false });
  });

  it('takes the treats only when the server has a strictly newer write, and then whole', () => {
    const mine = treats('pizza', 1000);
    const take = (server: WireTreats | null, local: WireTreats | null = mine) => {
      const { merged, changed } = mergeFamily({ ...EMPTY, treats: local }, { ...EMPTY, treats: server });
      return { treats: merged.treats, changed };
    };
    expect(take(treats('movie', 999))).toEqual({ treats: mine, changed: false });
    expect(take(treats('movie', 1000))).toEqual({ treats: mine, changed: false });
    expect(take(treats('movie', 1001))).toEqual({ treats: treats('movie', 1001), changed: true });
    // A parent who cleared them all wrote that too.
    expect(take({ items: {}, updatedAt: 1001 })).toEqual({ treats: { items: {}, updatedAt: 1001 }, changed: true });
    expect(take(null)).toEqual({ treats: mine, changed: false });
    expect(take(treats('movie', 1), null)).toEqual({ treats: treats('movie', 1), changed: true });
  });

  it('does not touch its inputs', () => {
    const local = { ...EMPTY, profiles: [comet], stars: { p1: { a: 1 } } };
    mergeFamily(local, { ...EMPTY, profiles: [orbit], stars: { p1: { a: 3 } } });
    expect(local).toEqual({ ...EMPTY, profiles: [comet], stars: { p1: { a: 1 } } });
  });
});

describe('the attempt log', () => {
  it('gives an attempt from version 1 an id and marks it unsent, losing nothing', () => {
    const old = { id: 7, ...attempt() };
    const upgraded = withSyncFields(old);
    expect(upgraded).toEqual({ ...old, uid: expect.stringMatching(/^[0-9a-f]{32}$/), synced: 0 });
    expect(withSyncFields(old).uid).not.toBe(upgraded.uid);
    expect(old).not.toHaveProperty('uid');
  });

  it('fills those fields itself, so games do not have to', async () => {
    await store.addAttempt(attempt(1));
    await store.addAttempt(attempt(2));
    const [a, b] = await store.unsyncedAttempts(10);
    expect(a.uid).not.toBe(b.uid);
    await store.markSynced([a.uid]);
    expect((await store.unsyncedAttempts(10)).map((x) => x.uid)).toEqual([b.uid]);
  });
});

describe('sync', () => {
  it('sends nothing without a family code', async () => {
    const calls = fakeService(echo);
    await store.addAttempt(attempt());
    expect(await syncNow()).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('sends nothing while the device is offline', async () => {
    const calls = fakeService(echo);
    await store.set(FAMILY_CODE, CODE);
    vi.stubGlobal('navigator', { onLine: false });
    expect(await syncNow()).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('sends players, stars, skills and new attempts, then marks the attempts sent', async () => {
    const calls = fakeService(echo);
    const child = await addProfile('Comet', 5, 2);
    await awardStars(child.id, 'make10:1', 2);
    await store.putSkill(skill({ childId: child.id }));
    await store.addAttempt({ ...attempt(), childId: child.id });
    await store.set(FAMILY_CODE, CODE);

    expect(await syncNow()).toBe(false);

    expect(calls).toHaveLength(1);
    const [{ url, method, auth, body }] = calls;
    expect([method, url, auth]).toEqual(['POST', 'http://localhost:8797/v1/sync', `Bearer ${CODE}`]);
    expect(body.profiles).toEqual([child]);
    expect(body.stars).toEqual({ [child.id]: { 'make10:1': 2 } });
    expect(body.skills).toHaveLength(1);
    expect(Object.keys(body.attempts[0]).sort()).toEqual(
      ['childId', 'correct', 'firstTry', 'gameId', 'itemKey', 'responseMs', 'skillId', 'ts', 'uid'],
    );
    expect(await unsynced()).toBe(0);
    expect(await lastSyncAt()).toBeGreaterThan(0);

    // With nothing new, the next one sends no player, and one request is all it takes.
    await syncNow();
    expect(calls.map((c) => [c.body.profiles, c.body.attempts])[1]).toEqual([[], []]);
    expect(calls).toHaveLength(2);
    expect(await waiting()).toEqual([]);
  });

  it('talks to the real service only when not on localhost', async () => {
    const calls = fakeService(echo);
    await store.set(FAMILY_CODE, CODE);
    vi.stubGlobal('location', { hostname: 'amitm30.github.io' });
    await syncNow();
    expect(calls[0].url).toMatch(/^https:\/\//);
  });

  it('brings in what other devices earned, and says so', async () => {
    fakeService(() => reply({ profiles: [orbit], stars: { p2: { 'lander:1': 3 } }, skills: [] }));
    await store.set(FAMILY_CODE, CODE);
    expect(await syncNow()).toBe(true);
    expect(await listProfiles()).toEqual([orbit]);
    expect(await getStars('p2')).toEqual({ 'lander:1': 3 });
    expect(await syncNow()).toBe(false);
  });

  it('sends the treats, and brings in a newer write from another device', async () => {
    const calls = fakeService((call, n) => (n === 1 ? echo(call) : reply({ ...EMPTY, treats: treats('movie', 9e15) })));
    await store.set(FAMILY_CODE, CODE);
    await setTreat('rocket-pad', 'pizza');
    expect(await syncNow()).toBe(false);
    expect(calls[0].body.treats).toEqual(treats('pizza', expect.any(Number)));
    expect(await syncNow()).toBe(true);
    expect(await getTreats()).toEqual(treats('movie', 0).items);
    expect((await store.familyState()).treats).toEqual(treats('movie', 9e15));
  });

  it('does not undo a treat written here while an older one was on its way', async () => {
    await store.set(FAMILY_CODE, CODE);
    fakeService(async () => {
      await setTreat('rocket-pad', 'pizza');
      return reply({ ...EMPTY, treats: treats('movie', 1000) });
    });
    await syncNow();
    expect(await getTreats()).toEqual(treats('pizza', 0).items);
  });

  it('works with a service from before treats, which does not mention them', async () => {
    fakeService(() => reply({ profiles: [orbit], stars: {}, skills: [] }));
    await store.set(FAMILY_CODE, CODE);
    await setTreat('rocket-pad', 'pizza');
    expect(await syncNow()).toBe(true);
    expect(await getTreats()).toEqual(treats('pizza', 0).items);
  });

  it.each([
    ['a server fault', () => reply({ error: 'x' }, 500)],
    ['too many requests', () => reply({ error: 'x' }, 429)],
    ['a dropped connection', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['an answer that is not JSON', () => new Response('<html>', { status: 200 })],
  ])('keeps attempts for next time after %s, and does not throw', async (_name, answer) => {
    fakeService(answer);
    await store.set(FAMILY_CODE, CODE);
    await store.addAttempt(attempt());
    expect(await syncNow()).toBe(false);
    expect(await unsynced()).toBe(1);
    expect(await lastSyncAt()).toBeNull();
  });

  it('sends a long backlog in batches, and each attempt once', async () => {
    const calls = fakeService(echo);
    await store.set(FAMILY_CODE, CODE);
    for (let n = 0; n < 1203; n++) await store.addAttempt(attempt(n));
    await syncNow();
    expect(calls.map((c) => c.body.attempts.length)).toEqual([500, 500, 203]);
    expect(new Set(calls.flatMap((c) => c.body.attempts.map((a) => a.uid))).size).toBe(1203);
    expect(await unsynced()).toBe(0);
  });

  it('keeps what did get through when a later batch fails', async () => {
    fakeService((call, n) => (n === 1 ? echo(call) : reply({}, 503)));
    await store.set(FAMILY_CODE, CODE);
    for (let n = 0; n < 700; n++) await store.addAttempt(attempt(n));
    await syncNow();
    expect(await unsynced()).toBe(200);
  });

  it('sends what a 429 held back with a later sync, and keeps the stars', async () => {
    const calls = fakeService((call, n) => (n === 2 ? reply({ error: 'x' }, 429) : echo(call)));
    await store.set('profiles', [comet]);
    await awardStars('p1', 'make10:1', 3);
    await store.set(FAMILY_CODE, CODE);
    for (let n = 0; n < 700; n++) await store.addAttempt(attempt(n));
    await syncNow();
    expect(await unsynced()).toBe(200);
    expect(await getStars('p1')).toEqual({ 'make10:1': 3 });
    expect(await familyCode()).toBe(CODE);
    await syncNow();
    expect(calls.at(-1)!.body.attempts).toHaveLength(200);
    expect(await unsynced()).toBe(0);
  });

  it('drops the answer if everything was erased while it was on its way', async () => {
    fakeService(async () => {
      await store.resetAll();
      return reply({ profiles: [orbit], stars: { p2: { 'lander:1': 3 } }, skills: [skill()] });
    });
    await store.set(FAMILY_CODE, CODE);
    expect(await syncNow()).toBe(false);
    expect(await listProfiles()).toEqual([]);
    expect(await getStars('p2')).toEqual({});
    expect(await store.allSkills()).toEqual([]);
    expect(await lastSyncAt()).toBeNull();
  });

  it('keeps stars earned here while the answer was on its way', async () => {
    await store.set('profiles', [comet]);
    await store.set(FAMILY_CODE, CODE);
    fakeService(async () => {
      await awardStars('p1', 'make10:1', 3);
      return reply({ profiles: [comet], stars: { p1: { 'make10:1': 1, 'make10:2': 2 } }, skills: [] });
    });
    await syncNow();
    expect(await getStars('p1')).toEqual({ 'make10:1': 3, 'make10:2': 2 });
  });

  it('keeps an edit made while an answer was on its way, and then sends it', async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const calls = fakeService(async (call, n) => {
      if (n === 1) await gate;
      return echo(call);
    });
    await store.set('profiles', [comet]);
    await store.sendPlayer('p1');
    await store.set(FAMILY_CODE, CODE);
    const first = syncNow();
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    await editProfile('p1', { tag: 'Comet', age: 10, avatar: 2 });
    const second = syncNow();
    release();
    await Promise.all([first, second]);
    expect(calls.map((c) => c.body.profiles[0].age)).toEqual([5, 10]);
    expect(await listProfiles()).toEqual([{ ...comet, age: 10 }]);
    expect(await waiting()).toEqual([]);
  });

  it.each([
    ['nothing', 2, 10, 2],
    ['only the character', 7, 10, 7],
  ])('keeps an age that arrived while the form was open, with %s changed', async (_what, picked, age, avatar) => {
    await store.set('profiles', [comet]);
    await store.set(FAMILY_CODE, CODE);
    const [opened] = await listProfiles();
    const calls = fakeService(({ body: { attempts, ...state } }) => reply({ ...state, profiles: [{ ...comet, age: 10 }] }));
    // Another device's edit lands, and then the parent taps "Save" on a form that still shows age 5.
    await syncNow();
    await editProfile(opened.id, changesTo(opened, opened.tag, opened.age, picked));
    expect(await listProfiles()).toEqual([{ ...comet, age, avatar }]);
    expect(await waiting()).toEqual(picked === comet.avatar ? [] : ['p1']);
    expect(calls).toHaveLength(1);
  });

  it('sends a player the service does not know at once, and only once if it will not have them', async () => {
    // Takes no player at all.
    const calls = fakeService(({ body: { attempts, ...state } }) => reply({ ...state, profiles: [] }));
    await store.set('profiles', [comet]);
    await store.set(FAMILY_CODE, CODE);
    await syncNow();
    expect(calls.map((c) => c.body.profiles)).toEqual([[], [comet]]);
    expect(await waiting()).toEqual(['p1']);
    // Nothing was reached that had not been, until the player is sent and refused again.
    await syncNow();
    expect(calls.map((c) => c.body.profiles)).toEqual([[], [comet], [comet]]);
    expect(await listProfiles()).toEqual([comet]);
  });

  it('ends even if the service forgets a different player every time', async () => {
    const calls = fakeService(({ body: { attempts, ...state } }, n) => reply({ ...state, profiles: [n % 2 ? comet : orbit] }));
    await store.set('profiles', [comet, orbit]);
    await store.set(FAMILY_CODE, CODE);
    await syncNow();
    expect(calls).toHaveLength(2);
  });

  it('does not call it synced while a player still has to go', async () => {
    fakeService(({ body: { attempts, ...state } }, n) => (n === 1 ? reply({ ...state, profiles: [] }) : reply({}, 500)));
    await store.set('profiles', [comet]);
    await store.set(FAMILY_CODE, CODE);
    await syncNow();
    expect(await lastSyncAt()).toBeNull();
    expect(await waiting()).toEqual(['p1']);
  });

  it('writes nothing about players when there is nothing new', async () => {
    const calls = fakeService(echo);
    await store.set(FAMILY_CODE, CODE);
    await addProfile('Comet', 5, 2);
    await syncNow();
    const set = vi.spyOn(store, 'set');
    expect(await syncNow()).toBe(false);
    expect(calls.at(-1)!.body.profiles).toEqual([]);
    // Only the time of this sync.
    expect(set.mock.calls.map(([key]) => key)).toEqual(['lastSync']);
    set.mockRestore();
  });

  it('still has an edit to send after an answer that never came', async () => {
    await store.set('profiles', [comet]);
    await store.set(FAMILY_CODE, CODE);
    await editProfile('p1', { tag: 'Comet', age: 10, avatar: 2 });
    fakeService(() => Promise.reject(new TypeError('Failed to fetch')));
    await syncNow();
    expect(await waiting()).toEqual(['p1']);
  });

  it('runs one at a time, and once more for calls made during a run', async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const calls = fakeService(async (call, n) => {
      if (n === 1) await gate;
      return echo(call);
    });
    await store.set(FAMILY_CODE, CODE);
    const first = syncNow();
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    await store.addAttempt(attempt());
    const during = [syncNow(), syncNow(), syncNow()];
    release();
    await Promise.all([first, ...during]);
    expect(calls.map((c) => c.body.attempts.length)).toEqual([0, 1]);
    await syncNow();
    expect(calls).toHaveLength(3);
  });
});

describe('which players are still to be sent', () => {
  const settle = (waiting: string[], sent: WireProfile[], here: WireProfile[], answer: WireProfile[]) =>
    stillToSend(waiting, sent, here, answer);

  it('drops one that arrived as it still is here', () => {
    expect(settle(['p1'], [comet], [comet], [comet])).toEqual({ waiting: [], more: false });
  });

  it('keeps one that changed here since it was sent', () => {
    const edited = { ...comet, age: 10 };
    expect(settle(['p1'], [comet], [edited], [comet])).toEqual({ waiting: ['p1'], more: false });
    expect(settle(['p9'], [comet], [{ ...comet, mergedInto: 'p0' }], [comet]).waiting).toContain('p1');
  });

  it('keeps one that was not in the request', () => {
    expect(settle(['p1', 'p2'], [comet], [comet, orbit], [comet, orbit])).toEqual({ waiting: ['p2'], more: false });
  });

  it('adds one the answer does not have, and asks for one more round if that one was not sent', () => {
    expect(settle([], [], [comet, orbit], [orbit])).toEqual({ waiting: ['p1'], more: true });
    expect(settle(['p1'], [comet], [comet], [])).toEqual({ waiting: ['p1'], more: false });
  });

  it('adds one whose join the answer does not have', () => {
    const goes = { ...orbit, mergedInto: 'p1' };
    expect(settle([], [], [comet, goes], [comet, orbit])).toEqual({ waiting: ['p2'], more: true });
    expect(settle([], [], [comet, goes], [comet, goes])).toEqual({ waiting: [], more: false });
  });

  it('lets a change that is still to be sent win over the answer, but no other', () => {
    const local = { ...EMPTY, profiles: [{ ...comet, age: 10 }, orbit] };
    const server = { ...EMPTY, profiles: [comet, { ...orbit, age: 12 }] };
    const { merged, changed } = mergeFamily(local, server, new Set(['p1']));
    expect(merged.profiles.map((p) => p.age)).toEqual([10, 12]);
    expect(changed).toBe(true);
    expect(mergeFamily(local, { ...EMPTY, profiles: [comet] }, new Set(['p1'])).changed).toBe(false);
  });

  it('still takes a join the answer brings for a player with a change to send', () => {
    const local = { ...EMPTY, profiles: [comet, { ...orbit, age: 12 }] };
    const server = { ...EMPTY, profiles: [comet, { ...orbit, mergedInto: 'p1' }] };
    expect(mergeFamily(local, server, new Set(['p2'])).merged.profiles[1]).toEqual({ ...orbit, age: 12, mergedInto: 'p1' });
  });
});

describe('joined players', () => {
  const twin: WireProfile = { ...comet, id: 'p9', createdAt: 9 };
  const joined: WireProfile = { ...twin, mergedInto: 'p1' };

  it('takes in a join made on another device, with everything this device has', async () => {
    await store.set('profiles', [comet, twin]);
    await awardStars('p9', 'make10:1', 3);
    await store.addAttempt({ ...attempt(), childId: 'p9' });
    await store.set(FAMILY_CODE, CODE);
    fakeService(() => reply({ ...EMPTY, profiles: [comet, joined], stars: { p1: { 'make10:2': 1 } } }));
    expect(await syncNow()).toBe(true);
    expect(await listProfiles()).toEqual([comet]);
    expect((await store.familyState()).stars).toEqual({ p1: { 'make10:1': 3, 'make10:2': 1 } });
    expect((await store.allAttempts()).map((a) => a.childId)).toEqual(['p1']);
    expect(await syncNow()).toBe(false);
  });

  it('sends a join made here, and keeps it when the answer has not heard of it', async () => {
    await store.set('profiles', [comet, twin]);
    await store.set(FAMILY_CODE, CODE);
    await joinPlayers('p1', 'p9');
    const calls = fakeService(() => reply({ ...EMPTY, profiles: [comet, twin], stars: { p9: { 'make10:1': 2 } } }));
    await syncNow();
    // Only the one the parent changed, not the one it was joined into.
    expect(calls[0].body.profiles).toEqual([joined]);
    expect(calls).toHaveLength(1);
    expect(await waiting()).toEqual(['p9']);
    expect(await listProfiles()).toEqual([comet]);
    expect((await store.familyState()).stars).toEqual({ p1: { 'make10:1': 2 } });
  });

  it('sends players from before joining existed as not joined', async () => {
    const { mergedInto, ...old } = comet;
    await store.set('profiles', [old]);
    await store.set(FAMILY_CODE, CODE);
    const calls = fakeService(echo);
    expect(await syncNow()).toBe(false);
    // The service turns out not to have them, so they follow.
    expect(calls.map((c) => c.body.profiles)).toEqual([[], [comet]]);
    expect(await store.get('profiles', [])).toEqual([old]);
  });
});

describe('making a family code', () => {
  it('draws valid codes from the whole alphabet', () => {
    const codes = Array.from({ length: 2000 }, randomCode);
    expect(codes.every(isFamilyCode)).toBe(true);
    expect(new Set(codes).size).toBe(codes.length);
    expect(new Set(codes.join(''))).toEqual(new Set(CODE_ALPHABET));
  });

  it('skips the bytes that would make some letters likelier', () => {
    // 31 letters: 248 is the last whole multiple, so 248 to 255 must not be used.
    const bytes = [248, 255, 0, 30, 31, 247, 250, 1, 2, 3, 4];
    vi.stubGlobal('crypto', {
      getRandomValues: (out: Uint8Array) => {
        out[0] = bytes.shift()!;
        return out;
      },
    });
    expect(randomCode()).toBe('A9A9BCDE');
  });

  it('shows no code if the service says there were too many requests', async () => {
    fakeService(() => reply({ error: 'x' }, 429));
    expect(await makeFamilyCode()).toBe('unreachable');
    expect(await familyCode()).toBeNull();
  });

  it('links the device once the service has the family, and sends everything', async () => {
    const calls = fakeService(echo);
    await store.set('profiles', [comet]);
    await store.addAttempt(attempt());
    expect(await makeFamilyCode()).toBe('ok');
    const code = (await familyCode())!;
    expect(isFamilyCode(code)).toBe(true);
    expect(calls.every((c) => c.auth === `Bearer ${code}`)).toBe(true);
    expect(calls[0].body.profiles).toEqual([comet]);
    expect(await unsynced()).toBe(0);
  });

  it('shows no code if the service could not be reached', async () => {
    fakeService(() => reply({}, 500));
    expect(await makeFamilyCode()).toBe('unreachable');
    expect(await familyCode()).toBeNull();
    const calls = fakeService(echo);
    vi.stubGlobal('navigator', { onLine: false });
    expect(await makeFamilyCode()).toBe('unreachable');
    expect(calls).toHaveLength(0);
  });
});

describe('joining a family', () => {
  const family = { profiles: [orbit], stars: { p2: { 'lander:1': 2 } }, skills: [], attempts: [] };

  it('accepts the code the way people type it, and brings the players over', async () => {
    known.set(orbit.id, orbit);
    const calls = fakeService((call) => (call.method === 'GET' ? reply(family) : echo(call)));
    expect(await joinFamily(' abcd-efgh ')).toBe('ok');
    expect(await familyCode()).toBe(CODE);
    expect(await listProfiles()).toEqual([orbit]);
    expect(await getStars('p2')).toEqual({ 'lander:1': 2 });
    expect(calls.map((c) => c.method)).toEqual(['GET', 'POST']);
  });

  it('keeps a change still to be sent over the first answer, and sends it', async () => {
    const calls = fakeService((call) => (call.method === 'GET' ? reply(family) : echo(call)));
    // The same player, as this device has since changed them.
    await store.set('profiles', [orbit]);
    await editProfile('p2', { tag: 'Orbit', age: 12, avatar: 1 });
    await joinFamily(CODE);
    expect((await listProfiles())[0].age).toBe(12);
    expect(calls[1].body.profiles).toEqual([{ ...orbit, age: 12 }]);
  });

  it('refuses a malformed code without asking the service', async () => {
    const calls = fakeService(echo);
    expect(await joinFamily('ABC')).toBe('bad-code');
    expect(await joinFamily('ABCD-EFG0')).toBe('bad-code');
    expect(calls).toHaveLength(0);
  });

  it('refuses a code no family has, and never creates one', async () => {
    const calls = fakeService(() => reply({ error: 'x' }, 404));
    expect(await joinFamily(CODE)).toBe('unknown');
    expect(await familyCode()).toBeNull();
    expect(calls.map((c) => c.method)).toEqual(['GET']);
  });

  it('says so when the service cannot be reached', async () => {
    fakeService(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(await joinFamily(CODE)).toBe('unreachable');
    expect(await familyCode()).toBeNull();
  });

  it('says it could not get through when there were too many requests', async () => {
    fakeService(() => reply({ error: 'x' }, 429));
    expect(await joinFamily(CODE)).toBe('unreachable');
    expect(await familyCode()).toBeNull();
  });

  it('still has the players if the sync after joining fails', async () => {
    fakeService((call) => (call.method === 'GET' ? reply(family) : reply({}, 500)));
    expect(await joinFamily(CODE)).toBe('ok');
    expect(await listProfiles()).toEqual([orbit]);
  });
});

describe('a family whose online copy was deleted', () => {
  const gone = () => reply({ error: 'x' }, 410);
  /** What the progress page remembers, in the browser's own storage. */
  let remembered: Map<string, string>;

  beforeEach(async () => {
    remembered = new Map([['wall-e.progressCode', CODE]]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => remembered.get(key) ?? null,
      setItem: (key: string, value: string) => remembered.set(key, value),
      removeItem: (key: string) => remembered.delete(key),
    });
    await store.set('profiles', [comet]);
    await awardStars('p1', 'make10:1', 3);
    await store.addAttempt(attempt(1));
    await store.set(FAMILY_CODE, CODE);
    fakeService(echo);
    await syncNow();
    await store.addAttempt(attempt(2));
    expect(await unsynced()).toBe(1);
  });

  /** Unlinked, and with everything still here, ready to go to a family made later. */
  const expectOnItsOwn = async () => {
    expect(await familyCode()).toBeNull();
    expect(await lastSyncAt()).toBeNull();
    expect(remembered.size).toBe(0);
    expect(await listProfiles()).toEqual([comet]);
    expect(await getStars('p1')).toEqual({ 'make10:1': 3 });
    const calls = fakeService(echo);
    await syncNow();
    expect(calls).toHaveLength(0);
    await makeFamilyCode();
    expect(calls.at(-1)!.body.attempts.map((a) => a.itemKey)).toEqual(['item-1', 'item-2']);
  };

  it('lets go of the code when a sync is told so, and keeps all progress', async () => {
    const calls = fakeService(gone);
    expect(await syncNow()).toBe(false);
    expect(calls).toHaveLength(1);
    await expectOnItsOwn();
  });

  it('keeps the code of another family that the progress page remembers', async () => {
    remembered.set('wall-e.progressCode', 'HGFEDCBA');
    fakeService(gone);
    await syncNow();
    expect([...remembered.values()]).toEqual(['HGFEDCBA']);
  });

  it('is unknown to whoever joins or looks', async () => {
    await store.resetAll();
    const calls = fakeService(gone);
    expect(await joinFamily(CODE)).toBe('unknown');
    expect(await familyCode()).toBeNull();
    expect(await fetchProgress(CODE)).toBeNull();
    expect(calls.map((c) => c.method)).toEqual(['GET', 'GET']);
  });

  it('is deleted only after one more sync has brought the latest stars here', async () => {
    const calls = fakeService((call) =>
      call.method === 'DELETE'
        ? new Response(null, { status: 204 })
        : reply({ ...EMPTY, profiles: [comet], stars: { p1: { 'make10:2': 2 } } }),
    );
    expect(await deleteOnlineCopy()).toBe('ok');
    expect(calls.map((c) => `${c.method} ${c.url.split('8797')[1]} ${c.auth}`)).toEqual([
      `POST /v1/sync Bearer ${CODE}`,
      `DELETE /v1/family Bearer ${CODE}`,
    ]);
    expect(await getStars('p1')).toEqual({ 'make10:1': 3, 'make10:2': 2 });
    await store.set('stars.p1', { 'make10:1': 3 });
    await expectOnItsOwn();
  });

  it.each([
    ['the service cannot be reached', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the service has a fault', () => reply({}, 500)],
    ['there were too many requests', () => reply({}, 429)],
  ])('is not deleted when %s', async (_name, answer) => {
    const calls = fakeService(answer);
    expect(await deleteOnlineCopy()).toBe('unreachable');
    expect(calls.map((c) => c.method)).toEqual(['POST']);
    expect(await familyCode()).toBe(CODE);
  });

  it('is not deleted while this device is offline', async () => {
    const calls = fakeService(echo);
    vi.stubGlobal('navigator', { onLine: false });
    expect(await deleteOnlineCopy()).toBe('unreachable');
    expect(calls).toHaveLength(0);
  });

  it('says nothing was deleted when the delete itself is one request too many', async () => {
    fakeService((call) => (call.method === 'DELETE' ? reply({}, 429) : echo(call)));
    expect(await deleteOnlineCopy()).toBe('unreachable');
    expect(await familyCode()).toBe(CODE);
  });

  it('stays linked when no answer to the delete comes back, and finds out at the next try', async () => {
    fakeService((call) => (call.method === 'DELETE' ? Promise.reject(new TypeError('Failed to fetch')) : echo(call)));
    expect(await deleteOnlineCopy()).toBe('unsure');
    expect(await familyCode()).toBe(CODE);
    const calls = fakeService(gone);
    expect(await deleteOnlineCopy()).toBe('ok');
    expect(calls.map((c) => c.method)).toEqual(['POST']);
    await expectOnItsOwn();
  });
});

describe('reading progress', () => {
  it('tells an unknown family from a service that is down', async () => {
    fakeService(() => reply({}, 404));
    expect(await fetchProgress(CODE)).toBeNull();
    fakeService(() => reply({}, 500));
    await expect(fetchProgress(CODE)).rejects.toThrow();
  });
});

describe('backup and erase', () => {
  it('forgets on erase which players were to be sent', async () => {
    await addProfile('Comet', 5, 2);
    await store.resetAll();
    expect(await waiting()).toEqual([]);
  });

  it('leaves the family code out of the backup file', async () => {
    await store.set('profiles', [comet]);
    await store.set(FAMILY_CODE, CODE);
    const file = JSON.stringify(await store.exportAll());
    expect(file).not.toContain(CODE);
    expect(file).toContain('Comet');
  });

  it('unlinks the device and forgets the player who was playing', async () => {
    await store.set(FAMILY_CODE, CODE);
    const child = await addProfile('Comet', 5, 2);
    setActive(child);
    expect(await loadActive()).toEqual(child);
    await store.resetAll();
    expect(await familyCode()).toBeNull();
    expect(await loadActive()).toBeNull();
  });
});

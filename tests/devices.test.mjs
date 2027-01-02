import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import service from '../worker/src/index';
import { openDb } from './d1.mjs';

/**
 * Several devices with their own storage, and the real service between them:
 * whatever order they sync in, edits arrive and nothing a child earned is lost.
 */

let db;
/** Set to make the next request fail: before it reaches the service, or on the way back. */
let lose;
/** The players of the last request the service got. */
let posted;
/** Set to do something while the next answer is on its way. */
let meanwhile;

beforeEach(() => {
  db = openDb();
  lose = null;
  meanwhile = null;
  vi.stubGlobal('location', { hostname: 'localhost' });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', async (url, init) => {
    const fault = lose;
    lose = null;
    if (fault === 'request') throw new TypeError('Failed to fetch');
    if (init.body) posted = JSON.parse(init.body).profiles;
    // The limit on requests has tests of its own.
    const env = { DB: db, LIMITER: { limit: async () => ({ success: true }) } };
    const response = await service.fetch(new Request(url, init), env);
    const during = meanwhile;
    meanwhile = null;
    await during?.();
    if (fault === 'answer') throw new TypeError('Failed to fetch');
    return response;
  });
});
afterEach(() => vi.unstubAllGlobals());

/** A device with its own copy of the game's storage, in memory. */
async function device() {
  vi.resetModules();
  const parts = await Promise.all(
    ['store', 'sync', 'profiles', 'stars'].map((name) => import(`../src/core/${name}.ts`)),
  );
  return Object.assign({}, ...parts);
}

/** As a game from before this change: every player goes, every time, and the answer wins. */
async function oldSync(old) {
  const code = await old.familyCode();
  const batch = await old.store.unsyncedAttempts(500);
  const attempts = batch.map(({ id, synced, ...attempt }) => attempt);
  const body = JSON.stringify({ ...(await old.store.familyState()), attempts });
  const response = await fetch('http://localhost:8797/v1/sync', {
    method: 'POST',
    headers: { Authorization: `Bearer ${code}` },
    body,
  });
  await old.store.markSynced(attempts.map((a) => a.uid));
  await old.store.mergeFromServer(code, await response.json());
}

const ages = async (d) => (await d.listProfiles()).map((p) => [p.tag, p.age]).sort();
const online = () => db.rows('SELECT tag, age FROM profiles WHERE merged_into IS NULL ORDER BY tag').map((p) => [p.tag, p.age]);

/** A tablet with "Comet" and a family code, and a laptop linked to it. */
async function family() {
  const tablet = await device();
  const comet = await tablet.addProfile('Comet', 6, 0);
  await tablet.makeFamilyCode();
  const laptop = await device();
  await laptop.joinFamily(await tablet.familyCode());
  return { tablet, laptop, id: comet.id };
}

describe('an edited player', () => {
  it('reaches the other device, and stays through every later sync', async () => {
    const { tablet, laptop, id } = await family();
    await tablet.editProfile(id, { tag: 'Comet', age: 10, avatar: 0 });
    await tablet.syncNow();
    for (const d of [laptop, laptop, tablet, laptop]) {
      await d.syncNow();
      expect(online()).toEqual([['Comet', 10]]);
    }
    expect(await ages(laptop)).toEqual([['Comet', 10]]);
    expect(posted).toEqual([]);
  });

  it('arrives later when made offline', async () => {
    const { tablet, laptop, id } = await family();
    vi.stubGlobal('navigator', { onLine: false });
    await tablet.editProfile(id, { tag: 'Nova', age: 10, avatar: 0 });
    await tablet.syncNow();
    vi.stubGlobal('navigator', { onLine: true });
    await laptop.syncNow();
    await tablet.syncNow();
    await laptop.syncNow();
    expect(await ages(laptop)).toEqual([['Nova', 10]]);
  });

  it('goes to whoever was edited and synced last', async () => {
    const { tablet, laptop, id } = await family();
    await tablet.editProfile(id, { tag: 'Comet', age: 10, avatar: 0 });
    await tablet.syncNow();
    await laptop.syncNow();
    await laptop.editProfile(id, { tag: 'Comet', age: 11, avatar: 0 });
    await laptop.syncNow();
    await tablet.syncNow();
    expect([await ages(tablet), await ages(laptop), online()]).toEqual([[['Comet', 11]], [['Comet', 11]], [['Comet', 11]]]);
  });

  it('is not made by "Save" with nothing changed', async () => {
    const { tablet, laptop, id } = await family();
    await tablet.editProfile(id, { tag: 'Comet', age: 10, avatar: 0 });
    await tablet.syncNow();
    // The laptop has not heard of it yet.
    const [opened] = await laptop.listProfiles();
    await laptop.editProfile(id, laptop.changesTo(opened, 'Comet', 6, 0));
    await laptop.syncNow();
    expect(await ages(laptop)).toEqual([['Comet', 10]]);
  });

  it('made while a request is on its way is kept, and sent next', async () => {
    const { tablet, laptop, id } = await family();
    await laptop.editProfile(id, { age: 8 });
    await laptop.syncNow();
    meanwhile = () => tablet.editProfile(id, { age: 10 });
    await tablet.syncNow();
    expect(await ages(tablet)).toEqual([['Comet', 10]]);
    await tablet.syncNow();
    await laptop.syncNow();
    expect([await ages(laptop), online()]).toEqual([[['Comet', 10]], [['Comet', 10]]]);
  });

  it('is taken back by a device with an old version, and the others follow it', async () => {
    const { tablet, laptop, id } = await family();
    await tablet.editProfile(id, { tag: 'Comet', age: 10, avatar: 0 });
    await tablet.syncNow();
    await oldSync(laptop);
    await tablet.syncNow();
    expect([await ages(tablet), online()]).toEqual([[['Comet', 6]], [['Comet', 6]]]);
  });
});

describe('players the service does not know', () => {
  it('go from a device that links with its own, and reach the other', async () => {
    const tablet = await device();
    await tablet.addProfile('Comet', 6, 0);
    await tablet.makeFamilyCode();
    const laptop = await device();
    await laptop.addProfile('Orbit', 11, 1);
    // A player from before this version: on no list of things to send.
    await laptop.store.set('profiles', [
      ...(await laptop.store.get('profiles', [])),
      { id: 'old', tag: 'Vega', age: 8, avatar: 2, createdAt: 5 },
    ]);
    await laptop.joinFamily(await tablet.familyCode());
    await tablet.syncNow();
    const all = [['Comet', 6], ['Orbit', 11], ['Vega', 8]];
    expect([await ages(tablet), await ages(laptop), online()]).toEqual([all, all, all]);
  });

  it('come back when the online copy was started afresh, with a join and the stars', async () => {
    const { tablet, laptop, id } = await family();
    const twin = await laptop.addProfile('Comet', 6, 0);
    await laptop.syncNow();
    await laptop.awardStars(twin.id, 'make10:1', 3);
    await laptop.joinPlayers(id, twin.id);
    db = openDb();
    await laptop.syncNow();
    await tablet.syncNow();
    expect(online()).toEqual([['Comet', 6]]);
    expect(db.rows('SELECT merged_into AS m FROM profiles WHERE id != (SELECT id FROM profiles ORDER BY created_at, id)')).toEqual([{ m: id }]);
    expect(await tablet.getStars(id)).toEqual({ 'make10:1': 3 });
  });

  it('a join made here reaches the other, also when the first sync after it is lost', async () => {
    for (const fault of ['request', 'answer']) {
      db = openDb();
      const { tablet, laptop, id } = await family();
      const twin = await tablet.addProfile('Comet', 7, 0);
      await tablet.syncNow();
      await laptop.syncNow();
      await tablet.joinPlayers(id, twin.id);
      lose = fault;
      await tablet.syncNow();
      await tablet.syncNow();
      await laptop.syncNow();
      expect(await ages(laptop), fault).toEqual([['Comet', 6]]);
    }
  });

  it('a new player made offline arrives', async () => {
    const { tablet, laptop } = await family();
    vi.stubGlobal('navigator', { onLine: false });
    await tablet.addProfile('Orbit', 11, 1);
    vi.stubGlobal('navigator', { onLine: true });
    await tablet.syncNow();
    await laptop.syncNow();
    expect(await ages(laptop)).toEqual([['Comet', 6], ['Orbit', 11]]);
  });
});

describe('any order of edits, stars, joins and syncs', () => {
  /** The same numbers every run, so a failure can be run again. */
  const random = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('ends in agreement with nothing lost (seed %i)', async (seed) => {
    const next = random(seed);
    const pick = (list) => list[Math.floor(next() * list.length)];
    const { tablet, laptop, id } = await family();
    const old = await device();
    await old.joinFamily(await tablet.familyCode());
    // Half the runs have a device that is not updated yet. It can undo an edit, but loses nothing.
    const withOld = seed % 2 === 0;
    const devices = withOld ? [tablet, laptop, old] : [tablet, laptop];
    const updated = [tablet, laptop];
    // All that was ever played, as it was written: under whoever was playing then.
    const stars = [];
    const skills = [];
    const attempts = [];
    const everyone = new Set([id]);
    for (let step = 0; step < 60; step++) {
      const d = pick(devices);
      const players = await d.listProfiles();
      const player = pick(players);
      const what = pick(['sync', 'sync', 'sync', 'edit', 'midway', 'play', 'play', 'add', 'join', 'lost']);
      const age = () => 4 + Math.floor(next() * 11);
      if (what === 'edit' && d !== old) await d.editProfile(player.id, { age: age() });
      if (what === 'midway' && d !== old) {
        const picked = age();
        let asked = false;
        meanwhile = async () => {
          // Picking the age that is there already is no edit, and the answer may bring another.
          asked = (await d.listProfiles()).some((p) => p.id === player.id && p.age !== picked);
          await d.editProfile(player.id, { age: picked });
        };
        await d.syncNow();
        // The answer on its way did not undo it. A round after it may have brought a join.
        const now = (await d.listProfiles()).find((p) => p.id === player.id);
        if (asked && now) expect(now.age, 'an edit made on the way stays').toBe(picked);
      }
      if (what === 'play') {
        const level = pick(['make10:1', 'make10:2']);
        const count = 1 + Math.floor(next() * 3);
        stars.push({ childId: player.id, level, count });
        await d.awardStars(player.id, level, count);
        const skillId = pick(['bonds-5', 'bonds-10']);
        const before = await d.store.getSkill(player.id, skillId);
        const skill = {
          childId: player.id,
          skillId,
          theta: 900 + step,
          attempts: (before?.attempts ?? 0) + 1,
          lastSeen: 1000 + step,
          nextReview: null,
          reviewStep: 0,
          state: 'practising',
          recent: [1],
        };
        skills.push(skill);
        await d.store.putSkill(skill);
        const itemKey = `step-${step}`;
        attempts.push({ childId: player.id, itemKey });
        await d.store.addAttempt({
          childId: player.id,
          skillId,
          itemKey,
          correct: true,
          firstTry: true,
          responseMs: 2000,
          gameId: 'make10',
          ts: Date.now(),
        });
      }
      if (what === 'add' && everyone.size < 6) everyone.add((await d.addProfile(`P${step}`, 8, 0)).id);
      if (what === 'join' && d !== old && players.length > 1) await d.joinPlayers(players[0].id, players.at(-1).id);
      if (what === 'lost') lose = pick(['request', 'answer']);
      if (what === 'sync' || what === 'lost') await (d === old ? oldSync(d).catch(() => {}) : d.syncNow());
    }
    lose = null;
    meanwhile = null;
    for (let round = 0; round < 3; round++) for (const d of devices) await (d === old ? oldSync(d) : d.syncNow());

    const rows = db.rows('SELECT id, merged_into AS mergedInto FROM profiles');
    expect(new Set(rows.map((r) => r.id)), 'every player is online').toEqual(everyone);
    const states = await Promise.all(devices.map((d) => d.store.familyState()));
    for (const state of states) {
      expect(new Set(state.profiles.map((p) => p.id))).toEqual(everyone);
      expect(new Map(state.profiles.map((p) => [p.id, p.mergedInto]))).toEqual(new Map(rows.map((r) => [r.id, r.mergedInto])));
    }

    // Nothing lost: for each child, the best stars and the richest skill of all that was written, under whoever they are now.
    const became = new Map(rows.filter((r) => r.mergedInto).map((r) => [r.id, r.mergedInto]));
    const child = (who) => (became.has(who) ? child(became.get(who)) : who);
    const bestStars = {};
    for (const { childId, level, count } of stars) {
      const levels = (bestStars[child(childId)] ??= {});
      levels[level] = Math.max(levels[level] ?? 0, count);
    }
    const richest = new Map();
    for (const skill of skills) {
      const childId = child(skill.childId);
      const key = `${childId}/${skill.skillId}`;
      const kept = richest.get(key);
      if (!kept || (skill.attempts - kept.attempts || skill.lastSeen - kept.lastSeen) > 0) richest.set(key, { ...skill, childId });
    }
    const byKey = (list) => new Map(list.map((s) => [`${s.childId}/${s.skillId}`, s]));
    const served = await (
      await fetch('http://localhost:8797/v1/progress', {
        method: 'GET',
        headers: { Authorization: `Bearer ${await tablet.familyCode()}` },
      })
    ).json();
    for (const state of [...states, served]) {
      expect(state.stars).toEqual(bestStars);
      expect(byKey(state.skills)).toEqual(richest);
    }
    const kept = db.rows('SELECT child_id AS childId, item_key AS itemKey FROM attempts');
    const sorted = (list) => list.map((a) => `${a.itemKey} ${a.childId}`).sort();
    expect(sorted(kept)).toEqual(sorted(attempts.map((a) => ({ ...a, childId: child(a.childId) }))));
    if (!withOld) for (const d of updated) expect(await ages(d)).toEqual(online());
    // Nothing is left to say.
    for (const d of updated) {
      await d.syncNow();
      expect(posted).toEqual([]);
    }
  });
});

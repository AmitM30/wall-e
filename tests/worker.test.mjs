import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteFamily, mergeFamily, readProgress } from '../worker/src/db';
import { cleanSyncRequest } from '../worker/src/validate';

/**
 * The service's SQL against the real migrations, for what the scenarios in
 * features/sync-api.feature are too coarse to show. Plain JavaScript, because
 * Cloudflare's types and the browser's do not fit in one program.
 */

const FAMILY = 'hash-of-the-code';
const MIGRATIONS = 'worker/migrations/';

/** As much of D1 as worker/src/db.ts uses, on the same engine. */
function openDb() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of readdirSync(MIGRATIONS).sort()) sqlite.exec(readFileSync(MIGRATIONS + file, 'utf8'));
  return {
    prepare: (sql) => ({ bind: (...values) => ({ sql, values }) }),
    async batch(statements) {
      sqlite.exec('BEGIN');
      const results = statements.map(({ sql, values }) => ({ results: sqlite.prepare(sql).all(...values) }));
      sqlite.exec('COMMIT');
      return results;
    },
    rows: (sql) => sqlite.prepare(sql).all().map((row) => ({ ...row })),
    written: () => sqlite.prepare('SELECT total_changes() AS n').get().n,
  };
}

/** Made in the order of their letters: "a" is the oldest. */
const player = (id, mergedInto = null) => ({
  id,
  tag: id.toUpperCase(),
  age: 6,
  avatar: 0,
  createdAt: id.charCodeAt(0),
  mergedInto,
});
const skill = (childId, lastSeen) => ({
  childId,
  skillId: 'bonds-10',
  theta: lastSeen + 0.5,
  attempts: 4,
  lastSeen,
  nextReview: null,
  reviewStep: 0,
  state: 'practising',
  recent: [1, 0],
});
const attempt = (childId, uid) => ({
  uid,
  childId,
  skillId: 'bonds-10',
  itemKey: '7+3',
  correct: true,
  firstTry: true,
  responseMs: 2000,
  gameId: 'make10',
  ts: Date.now(),
});

let db;
const sync = (body) => mergeFamily(db, FAMILY, cleanSyncRequest(body));
const pointers = ({ profiles }) => Object.fromEntries(profiles.map((p) => [p.id, p.mergedInto]));

beforeEach(async () => {
  db = openDb();
  await sync({
    profiles: [player('a'), player('b'), player('c')],
    stars: { a: { x: 1, y: 3 }, b: { x: 2 }, c: { x: 3, y: 1, z: 1 } },
    skills: [skill('a', 10), skill('b', 30), skill('c', 20)],
    attempts: [attempt('a', 'u1'), attempt('b', 'u2'), attempt('c', 'u3')],
  });
});

describe('joining players at the sync service', () => {
  it('follows a chain to its end, for all that is stored and all that still arrives', async () => {
    const all = { profiles: [player('c', 'b'), player('b', 'a')] };
    const state = await sync(all);
    expect(pointers(state)).toEqual({ a: null, b: 'a', c: 'b' });
    expect(state.stars).toEqual({ a: { x: 3, y: 3, z: 1 } });
    expect(state.skills).toEqual([{ ...skill('b', 30), childId: 'a' }]);

    const later = await sync({
      stars: { c: { z: 3 }, b: { z: 2 } },
      skills: [skill('c', 40), skill('b', 35)],
      attempts: [attempt('c', 'u4'), attempt('c', 'u3')],
    });
    expect(later.stars).toEqual({ a: { x: 3, y: 3, z: 3 } });
    expect(later.skills).toEqual([{ ...skill('c', 40), childId: 'a' }]);
    expect(db.rows('SELECT uid, child_id FROM attempts')).toEqual(
      ['u1', 'u2', 'u3', 'u4'].map((uid) => ({ uid, child_id: 'a' })),
    );
  });

  it('writes nothing when a sync brings nothing new, joined players or not', async () => {
    const state = await sync({ profiles: [player('c', 'b'), player('b', 'a')] });
    const before = db.written();
    expect(await sync({ ...state, attempts: [attempt('a', 'u1')] })).toEqual(state);
    expect(db.written()).toBe(before);
  });

  it.each([
    ['an older player into a newer one', player('a', 'b')],
    ['a player into themselves', player('b', 'b')],
    ['a player into one the family does not have', player('b', 'A')],
    ['a player whose pointer makes no sense', { ...player('b'), mergedInto: 7 }],
  ])('ignores a pointer that would join %s', async (_name, sent) => {
    const state = await sync({ profiles: [sent] });
    expect(pointers(state)).toEqual({ a: null, b: null, c: null });
    expect(Object.keys(state.stars)).toEqual(['a', 'b', 'c']);
  });

  it('keeps the first join when another device says something else, or nothing', async () => {
    await sync({ profiles: [player('c', 'b')] });
    expect(pointers(await sync({ profiles: [player('c', 'a')] })).c).toBe('b');
    expect(pointers(await sync({ profiles: [player('c')] })).c).toBe('b');
    const { mergedInto, ...silent } = player('c');
    expect(pointers(await sync({ profiles: [silent] })).c).toBe('b');
  });

  it('never joins players of another family', async () => {
    await mergeFamily(db, 'other', cleanSyncRequest({ profiles: [player('b')], stars: { b: { x: 1 } } }));
    await sync({ profiles: [player('b', 'a')] });
    const other = await readProgress(db, 'other');
    expect(pointers(other)).toEqual({ b: null });
    expect(other.stars).toEqual({ b: { x: 1 } });
  });
});

describe('deleting a family at the sync service', () => {
  it('knows a code no family ever had from one that was deleted', async () => {
    expect(await deleteFamily(db, 'never-used')).toBe(false);
    expect(await readProgress(db, 'never-used')).toBeNull();
    expect(await deleteFamily(db, FAMILY)).toBe(true);
    expect(await deleteFamily(db, FAMILY)).toBe(true);
    expect(await readProgress(db, FAMILY)).toBe('deleted');
    expect(await sync({ profiles: [player('a')] })).toBe('deleted');
    expect(db.rows('SELECT id FROM deleted_families')).toEqual([{ id: FAMILY }]);
  });
});

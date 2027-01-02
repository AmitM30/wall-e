import {
  PROGRESS_DAYS,
  type ProgressResponse,
  type SyncResponse,
  type WireProfile,
  type WireSkill,
  type WireTreats,
} from '../../src/core/syncContract';
import type { CleanSync } from './validate';

/**
 * All the SQL. Two habits keep it inside D1's free plan:
 * - each list goes in as one JSON string, because a statement may bind only
 *   100 values and a request may run only 50 statements;
 * - each DO UPDATE has a WHERE, because every row written counts, changed or not.
 *
 * In every statement ?1 is the family id.
 */

const PROGRESS_MS = PROGRESS_DAYS * 24 * 60 * 60 * 1000;

/**
 * Asked by every statement that adds rows, inside the batch itself: a check made
 * before it could be overtaken by a delete from another device.
 */
const NOT_DELETED = 'NOT EXISTS (SELECT 1 FROM deleted_families WHERE id = ?1)';

const ADD_FAMILY = `
  INSERT INTO families (id, created_at) SELECT ?1, ?2 WHERE ${NOT_DELETED} ON CONFLICT DO NOTHING`;

const MERGE_PROFILES = `
  INSERT INTO profiles (family_id, id, tag, age, avatar, created_at)
  SELECT ?1, value ->> 'id', value ->> 'tag', value ->> 'age', value ->> 'avatar', value ->> 'createdAt'
  FROM json_each(?2) WHERE ${NOT_DELETED}
  ON CONFLICT DO UPDATE SET tag = excluded.tag, age = excluded.age, avatar = excluded.avatar
  WHERE (tag, age, avatar) IS NOT (excluded.tag, excluded.age, excluded.avatar)`;

/**
 * Points joined players to who they became. Only ever from a newer player to an
 * older one this family has, so that no two joins can form a circle, and only
 * once: a device that has not heard of a join sends none, which changes nothing.
 */
const MERGE_JOINS = `
  UPDATE profiles SET merged_into = older.id
  FROM json_each(?2) AS sent
  JOIN profiles AS older ON older.family_id = ?1 AND older.id = sent.value ->> 'mergedInto'
  WHERE profiles.family_id = ?1 AND profiles.id = sent.value ->> 'id' AND profiles.merged_into IS NULL
    AND (older.created_at, older.id) < (profiles.created_at, profiles.id)`;

/** The higher star count wins, whichever device syncs last. */
const HIGHER_STARS_WIN = `
  ON CONFLICT DO UPDATE SET stars = excluded.stars
  WHERE excluded.stars > stars.stars`;

const MERGE_STARS = `
  INSERT INTO stars (family_id, child_id, level_key, stars)
  SELECT ?1, value ->> 'childId', value ->> 'levelKey', value ->> 'stars'
  FROM json_each(?2) WHERE ${NOT_DELETED}
  ${HIGHER_STARS_WIN}`;

/**
 * The state with more tries behind it wins, then the one practised later, whole:
 * mixing two would fit neither. The same rule as richerSkill in src/core/join.ts.
 */
const RICHER_SKILL_WINS = `
  ON CONFLICT DO UPDATE SET theta = excluded.theta, attempts = excluded.attempts,
    last_seen = excluded.last_seen, next_review = excluded.next_review,
    review_step = excluded.review_step, state = excluded.state, recent = excluded.recent
  WHERE (excluded.attempts, excluded.last_seen) > (skills.attempts, skills.last_seen)`;

const MERGE_SKILLS = `
  INSERT INTO skills (family_id, child_id, skill_id, theta, attempts, last_seen, next_review, review_step, state, recent)
  SELECT ?1, value ->> 'childId', value ->> 'skillId', value ->> 'theta', value ->> 'attempts',
    value ->> 'lastSeen', value ->> 'nextReview', value ->> 'reviewStep', value ->> 'state', value ->> 'recent'
  FROM json_each(?2) WHERE ${NOT_DELETED}
  ${RICHER_SKILL_WINS}`;

/** One record per family, and the newest write wins whole. */
const MERGE_TREATS = `
  INSERT INTO treats (family_id, treats, updated_at)
  SELECT ?1, value -> 'items', value ->> 'updatedAt'
  FROM json_each(?2) WHERE ${NOT_DELETED}
  ON CONFLICT DO UPDATE SET treats = excluded.treats, updated_at = excluded.updated_at
  WHERE excluded.updated_at > treats.updated_at`;

/** An attempt never changes, so a resend is simply ignored. */
const ADD_ATTEMPTS = `
  INSERT INTO attempts (family_id, uid, child_id, skill_id, item_key, correct, first_try, response_ms, game_id, ts)
  SELECT ?1, value ->> 'uid', value ->> 'childId', value ->> 'skillId', value ->> 'itemKey', value ->> 'correct',
    value ->> 'firstTry', value ->> 'responseMs', value ->> 'gameId', value ->> 'ts'
  FROM json_each(?2) WHERE ${NOT_DELETED}
  ON CONFLICT DO NOTHING`;

/** Each joined player and who they are now, starting from those who stay: C joined into B, and B into A, are both A. */
const BECAME = `
  WITH RECURSIVE became (old_id, new_id) AS (
    SELECT joined.id, stays.id
    FROM profiles AS joined JOIN profiles AS stays ON stays.family_id = ?1 AND stays.id = joined.merged_into
    WHERE joined.family_id = ?1 AND stays.merged_into IS NULL
    UNION ALL
    SELECT joined.id, became.new_id
    FROM became JOIN profiles AS joined ON joined.family_id = ?1 AND joined.merged_into = became.old_id
  )`;

/**
 * Moves everything under joined players to who they are now. Runs at every sync,
 * because a device may still send progress under the old player; with nothing to
 * move it writes nothing. CROSS JOIN and INDEXED BY make SQLite start from the
 * joined players. Left to itself it reads the family's whole history each time,
 * and rows read count too.
 */
const FOLD_JOINED = [
  `${BECAME}
  INSERT INTO stars (family_id, child_id, level_key, stars)
  SELECT ?1, new_id, level_key, stars.stars
  FROM became CROSS JOIN stars ON family_id = ?1 AND child_id = old_id WHERE true
  ${HIGHER_STARS_WIN}`,
  `${BECAME}
  DELETE FROM stars WHERE family_id = ?1 AND child_id IN (SELECT old_id FROM became)`,
  `${BECAME}
  INSERT INTO skills (family_id, child_id, skill_id, theta, attempts, last_seen, next_review, review_step, state, recent)
  SELECT ?1, new_id, skill_id, theta, attempts, last_seen, next_review, review_step, state, recent
  FROM became CROSS JOIN skills ON family_id = ?1 AND child_id = old_id WHERE true
  ${RICHER_SKILL_WINS}`,
  `${BECAME}
  DELETE FROM skills WHERE family_id = ?1 AND child_id IN (SELECT old_id FROM became)`,
  `${BECAME}
  UPDATE attempts INDEXED BY attempts_by_child SET child_id = (SELECT new_id FROM became WHERE old_id = child_id)
  WHERE family_id = ?1 AND child_id IN (SELECT old_id FROM became)`,
];

const IS_DELETED = 'SELECT 1 FROM deleted_families WHERE id = ?1';

/** Folds one device's state in and returns the family's. One batch, so all or nothing. */
export async function mergeFamily(
  db: D1Database,
  familyId: string,
  sync: CleanSync,
): Promise<SyncResponse | 'deleted'> {
  const merge = (sql: string, rows: unknown[]) => db.prepare(sql).bind(familyId, JSON.stringify(rows));
  const [deleted, ...results] = await db.batch([
    db.prepare(IS_DELETED).bind(familyId),
    db.prepare(ADD_FAMILY).bind(familyId, Date.now()),
    merge(MERGE_PROFILES, sync.profiles),
    merge(MERGE_JOINS, sync.profiles),
    merge(MERGE_STARS, sync.stars),
    merge(MERGE_SKILLS, sync.skills),
    merge(MERGE_TREATS, sync.treats ? [sync.treats] : []),
    merge(ADD_ATTEMPTS, sync.attempts),
    ...FOLD_JOINED.map((sql) => db.prepare(sql).bind(familyId)),
    ...selectState(db, familyId),
  ]);
  return deleted.results.length > 0 ? 'deleted' : toState(results.slice(-4));
}

/**
 * Deletes every row of a family and leaves only the mark that its code was
 * deleted. Returns whether there is such a mark: not for a code no family ever had.
 */
export async function deleteFamily(db: D1Database, familyId: string): Promise<boolean> {
  const mark = db
    .prepare('INSERT INTO deleted_families (id, deleted_at) SELECT id, ?2 FROM families WHERE id = ?1 ON CONFLICT DO NOTHING')
    .bind(familyId, Date.now());
  const clear = [
    'DELETE FROM families WHERE id = ?1',
    ...['profiles', 'stars', 'skills', 'attempts', 'treats'].map((table) => `DELETE FROM ${table} WHERE family_id = ?1`),
  ].map((sql) => db.prepare(sql).bind(familyId));
  const results = await db.batch([mark, ...clear, db.prepare(IS_DELETED).bind(familyId)]);
  return results[results.length - 1].results.length > 0;
}

/** Everything the progress page shows, or null if no device ever synced this family. */
export async function readProgress(db: D1Database, familyId: string): Promise<ProgressResponse | 'deleted' | null> {
  const [deleted, family, attempts, ...state] = await db.batch([
    db.prepare(IS_DELETED).bind(familyId),
    db.prepare('SELECT 1 FROM families WHERE id = ?1').bind(familyId),
    db
      .prepare(
        `SELECT child_id AS childId, ts, response_ms AS responseMs, game_id AS gameId, item_key AS itemKey
         FROM attempts WHERE family_id = ?1 AND ts >= ?2 ORDER BY ts`,
      )
      .bind(familyId, Date.now() - PROGRESS_MS),
    ...selectState(db, familyId),
  ]);
  if (deleted.results.length > 0) return 'deleted';
  if (family.results.length === 0) return null;
  return { ...toState(state), attempts: attempts.results as ProgressResponse['attempts'] };
}

function selectState(db: D1Database, familyId: string): D1PreparedStatement[] {
  return [
    `SELECT id, tag, age, avatar, created_at AS createdAt, merged_into AS mergedInto
     FROM profiles WHERE family_id = ?1 ORDER BY created_at, id`,
    `SELECT child_id AS childId, json_group_object(level_key, stars) AS levels
     FROM stars WHERE family_id = ?1 GROUP BY child_id`,
    `SELECT child_id AS childId, skill_id AS skillId, theta, attempts, last_seen AS lastSeen,
       next_review AS nextReview, review_step AS reviewStep, state, recent
     FROM skills WHERE family_id = ?1`,
    'SELECT treats, updated_at AS updatedAt FROM treats WHERE family_id = ?1',
  ].map((sql) => db.prepare(sql).bind(familyId));
}

/** Reads back the four results of selectState, in its order. */
function toState([profiles, stars, skills, treats]: D1Result[]): SyncResponse {
  const [written] = treats.results as { treats: string; updatedAt: number }[];
  return {
    profiles: profiles.results as WireProfile[],
    // fromEntries, not assignment: a child id of "__proto__" must stay plain data.
    stars: Object.fromEntries(
      (stars.results as { childId: string; levels: string }[]).map((r) => [r.childId, JSON.parse(r.levels)]),
    ),
    skills: (skills.results as (Omit<WireSkill, 'recent'> & { recent: string })[]).map((r) => ({
      ...r,
      recent: JSON.parse(r.recent) as number[],
    })),
    treats: written
      ? { items: JSON.parse(written.treats) as WireTreats['items'], updatedAt: written.updatedAt }
      : null,
  };
}

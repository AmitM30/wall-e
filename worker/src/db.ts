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
 */

const PROGRESS_MS = PROGRESS_DAYS * 24 * 60 * 60 * 1000;

const MERGE_PROFILES = `
  INSERT INTO profiles (family_id, id, tag, age, avatar, created_at)
  SELECT ?1, value ->> 'id', value ->> 'tag', value ->> 'age', value ->> 'avatar', value ->> 'createdAt'
  FROM json_each(?2) WHERE true
  ON CONFLICT DO UPDATE SET tag = excluded.tag, age = excluded.age, avatar = excluded.avatar
  WHERE (tag, age, avatar) IS NOT (excluded.tag, excluded.age, excluded.avatar)`;

/** The higher star count wins, whichever device syncs last. */
const MERGE_STARS = `
  INSERT INTO stars (family_id, child_id, level_key, stars)
  SELECT ?1, value ->> 'childId', value ->> 'levelKey', value ->> 'stars'
  FROM json_each(?2) WHERE true
  ON CONFLICT DO UPDATE SET stars = excluded.stars
  WHERE excluded.stars > stars.stars`;

/** The most recently practised state wins, whole: mixing two would fit neither. */
const MERGE_SKILLS = `
  INSERT INTO skills (family_id, child_id, skill_id, theta, attempts, last_seen, next_review, review_step, state, recent)
  SELECT ?1, value ->> 'childId', value ->> 'skillId', value ->> 'theta', value ->> 'attempts',
    value ->> 'lastSeen', value ->> 'nextReview', value ->> 'reviewStep', value ->> 'state', value ->> 'recent'
  FROM json_each(?2) WHERE true
  ON CONFLICT DO UPDATE SET theta = excluded.theta, attempts = excluded.attempts,
    last_seen = excluded.last_seen, next_review = excluded.next_review,
    review_step = excluded.review_step, state = excluded.state, recent = excluded.recent
  WHERE excluded.last_seen > skills.last_seen`;

/** One record per family, and the newest write wins whole. */
const MERGE_TREATS = `
  INSERT INTO treats (family_id, treats, updated_at)
  SELECT ?1, value -> 'items', value ->> 'updatedAt'
  FROM json_each(?2) WHERE true
  ON CONFLICT DO UPDATE SET treats = excluded.treats, updated_at = excluded.updated_at
  WHERE excluded.updated_at > treats.updated_at`;

/** An attempt never changes, so a resend is simply ignored. */
const ADD_ATTEMPTS = `
  INSERT INTO attempts (family_id, uid, child_id, skill_id, item_key, correct, first_try, response_ms, game_id, ts)
  SELECT ?1, value ->> 'uid', value ->> 'childId', value ->> 'skillId', value ->> 'itemKey', value ->> 'correct',
    value ->> 'firstTry', value ->> 'responseMs', value ->> 'gameId', value ->> 'ts'
  FROM json_each(?2) WHERE true
  ON CONFLICT DO NOTHING`;

/** Folds one device's state in and returns the family's. One batch, so all or nothing. */
export async function mergeFamily(db: D1Database, familyId: string, sync: CleanSync): Promise<SyncResponse> {
  const merge = (sql: string, rows: unknown[]) => db.prepare(sql).bind(familyId, JSON.stringify(rows));
  const results = await db.batch([
    db.prepare('INSERT INTO families (id, created_at) VALUES (?1, ?2) ON CONFLICT DO NOTHING').bind(familyId, Date.now()),
    merge(MERGE_PROFILES, sync.profiles),
    merge(MERGE_STARS, sync.stars),
    merge(MERGE_SKILLS, sync.skills),
    merge(MERGE_TREATS, sync.treats ? [sync.treats] : []),
    merge(ADD_ATTEMPTS, sync.attempts),
    ...selectState(db, familyId),
  ]);
  return toState(results.slice(-4));
}

/** Everything the progress page shows, or null if no device ever synced this family. */
export async function readProgress(db: D1Database, familyId: string): Promise<ProgressResponse | null> {
  const [family, attempts, ...state] = await db.batch([
    db.prepare('SELECT 1 FROM families WHERE id = ?1').bind(familyId),
    db
      .prepare(
        `SELECT child_id AS childId, ts, response_ms AS responseMs
         FROM attempts WHERE family_id = ?1 AND ts >= ?2 ORDER BY ts`,
      )
      .bind(familyId, Date.now() - PROGRESS_MS),
    ...selectState(db, familyId),
  ]);
  if (family.results.length === 0) return null;
  return { ...toState(state), attempts: attempts.results as ProgressResponse['attempts'] };
}

function selectState(db: D1Database, familyId: string): D1PreparedStatement[] {
  return [
    `SELECT id, tag, age, avatar, created_at AS createdAt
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

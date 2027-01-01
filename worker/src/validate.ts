import {
  cleanTreat,
  MAX_ATTEMPTS_PER_SYNC,
  type SyncRequest,
  type WireAttempt,
  type WireProfile,
  type WireSkill,
  type WireTreats,
} from '../../src/core/syncContract';

/**
 * Turns untrusted JSON into clean rows. A record that makes no sense is
 * dropped and the rest go through: the device would resend the same bad
 * record for ever, and must not be blocked by it.
 */

/** Far above what a family makes, low enough that one request stays cheap. */
const MAX_PROFILES = 50;
const MAX_STARS = 2000;
const MAX_SKILLS = 1000;
const MAX_TREATS = 50;

const SKILL_STATES = ['new', 'practising', 'mastered'] as const;

export interface StarRow {
  childId: string;
  levelKey: string;
  stars: number;
}

/** A SyncRequest with its stars laid out as rows. */
export interface CleanSync extends Omit<SyncRequest, 'stars'> {
  stars: StarRow[];
}

export function cleanSyncRequest(body: Record<string, unknown>): CleanSync {
  return {
    profiles: cleanList(body.profiles, MAX_PROFILES, cleanProfile),
    stars: cleanStars(body.stars),
    skills: cleanList(body.skills, MAX_SKILLS, cleanSkill),
    treats: cleanTreats(body.treats),
    attempts: cleanList(body.attempts, MAX_ATTEMPTS_PER_SYNC, cleanAttempt),
  };
}

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

function cleanList<T>(list: unknown, max: number, clean: (raw: Raw) => T | null): T[] {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, max)
    .map((raw) => (isObject(raw) ? clean(raw) : null))
    .filter((row) => row !== null);
}

/** Ids and keys: text that is there and is not absurdly long. */
function key(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= 100 ? v : null;
}

/** A whole number in range. Rounded, because a timer may hand over fractions. */
function whole(v: unknown, min: number, max: number): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const n = Math.round(v);
  return n >= min && n <= max ? n : null;
}

const time = (v: unknown): number | null => whole(v, 0, Number.MAX_SAFE_INTEGER);

/** The same rule as cleanTag in src/core/profiles.ts, which needs a browser to load. */
function cleanTag(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
}

/** Drops the whole record if any field came back null. */
function complete<T>(row: { [K in keyof T]: T[K] | null }): T | null {
  return Object.values(row).includes(null) ? null : (row as T);
}

function cleanProfile(raw: Raw): WireProfile | null {
  const row = complete<Omit<WireProfile, 'mergedInto'>>({
    id: key(raw.id),
    tag: cleanTag(raw.tag) || null,
    age: whole(raw.age, 1, 99),
    avatar: whole(raw.avatar, 0, 999),
    createdAt: time(raw.createdAt),
  });
  // null is a real value here ("not joined"), so it stays out of complete().
  return row && { ...row, mergedInto: key(raw.mergedInto) };
}

function cleanStars(stars: unknown): StarRow[] {
  if (!isObject(stars)) return [];
  const rows: StarRow[] = [];
  for (const [child, levels] of Object.entries(stars)) {
    if (!isObject(levels)) continue;
    for (const [level, count] of Object.entries(levels)) {
      const row = complete<StarRow>({ childId: key(child), levelKey: key(level), stars: whole(count, 0, 3) });
      if (row) rows.push(row);
      if (rows.length === MAX_STARS) return rows;
    }
  }
  return rows;
}

function cleanSkill(raw: Raw): WireSkill | null {
  // null is a real value here ("no review planned"), so it stays out of complete().
  const nextReview = raw.nextReview === null ? null : time(raw.nextReview);
  if (nextReview === null && raw.nextReview !== null) return null;
  const row = complete<Omit<WireSkill, 'nextReview'>>({
    childId: key(raw.childId),
    skillId: key(raw.skillId),
    theta: typeof raw.theta === 'number' && Number.isFinite(raw.theta) ? raw.theta : null,
    attempts: time(raw.attempts),
    lastSeen: time(raw.lastSeen),
    reviewStep: whole(raw.reviewStep, 0, 99),
    state: SKILL_STATES.find((s) => s === raw.state) ?? null,
    recent: cleanRecent(raw.recent),
  });
  return row && { ...row, nextReview };
}

function cleanRecent(recent: unknown): number[] | null {
  const ok = Array.isArray(recent) && recent.length <= 10 && recent.every((r) => r === 0 || r === 1);
  return ok ? recent : null;
}

/** null for a record that makes no sense, and for a game from before treats, which sends none. */
function cleanTreats(raw: unknown): WireTreats | null {
  if (!isObject(raw) || !isObject(raw.items)) return null;
  const updatedAt = time(raw.updatedAt);
  if (updatedAt === null) return null;
  const items: [string, WireTreats['items'][string]][] = [];
  for (const [building, treat] of Object.entries(raw.items).slice(0, MAX_TREATS)) {
    if (!isObject(treat) || key(building) === null) continue;
    const text = typeof treat.text === 'string' ? cleanTreat(treat.text) : '';
    if (text && typeof treat.given === 'boolean') items.push([building, { text, given: treat.given }]);
  }
  // fromEntries, not assignment: a key of "__proto__" must stay plain data.
  return { items: Object.fromEntries(items), updatedAt };
}

function cleanAttempt(raw: Raw): WireAttempt | null {
  return complete<WireAttempt>({
    uid: key(raw.uid),
    childId: key(raw.childId),
    skillId: key(raw.skillId),
    itemKey: key(raw.itemKey),
    correct: typeof raw.correct === 'boolean' ? raw.correct : null,
    firstTry: typeof raw.firstTry === 'boolean' ? raw.firstTry : null,
    responseMs: time(raw.responseMs),
    gameId: key(raw.gameId),
    ts: time(raw.ts),
  });
}

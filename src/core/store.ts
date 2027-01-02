import Dexie, { type Table } from 'dexie';
import { joinedPlayers } from './join';
import { mergeFamily, stillToSend } from './merge';
import { mergeKept, type Kept } from './newGames';
import type { SyncResponse, WireProfile, WireStars, WireTreats } from './syncContract';

/**
 * Local-first storage. Everything lives in IndexedDB on the device.
 * If IndexedDB is unavailable (private mode, tests), an in-memory copy is
 * used so the games still run; progress then lasts only for the session.
 */

export interface Attempt {
  id?: number;
  /** Unique across devices, so the sync service never counts a resend twice. */
  uid: string;
  /** 1 once the sync service has it. A number, because IndexedDB cannot index booleans. */
  synced: 0 | 1;
  childId: string;
  skillId: string;
  itemKey: string;
  correct: boolean;
  firstTry: boolean;
  responseMs: number;
  gameId: string;
  ts: number;
}

/** What a game hands over; the store adds the rest. */
export type NewAttempt = Omit<Attempt, 'id' | 'uid' | 'synced'>;

export interface SkillState {
  childId: string;
  skillId: string;
  theta: number;
  attempts: number;
  lastSeen: number;
  nextReview: number | null;
  reviewStep: number;
  state: 'new' | 'practising' | 'mastered';
  /** Last ten first-try results, 1 = right, 0 = wrong. */
  recent: number[];
}

interface KV {
  key: string;
  value: unknown;
}

/** kv key of the family code. It opens the family's progress, so treat it like a password. */
export const FAMILY_CODE = 'familyCode';
/** kv key of when everything here last reached the sync service. */
export const LAST_SYNC = 'lastSync';
/** kv keys of the family treats and of the time a parent last changed them. */
export const TREATS = 'treats';
export const TREATS_AT = 'treatsAt';
/** kv key of the ids of the players still to be sent to the sync service: made or changed here, or unknown to it. */
export const UNSENT_PLAYERS = 'unsentPlayers';
/** kv key of the place last shown on the hub as being built, as an index into PLACES. Stays on this device. */
export const PLACE_SEEN = 'placeSeen';
/** kv key, with a player's id after it, of what is remembered about their games (newGames.ts). Stays on this device. */
export const GAMES_PREFIX = 'games.';
export const STARS_PREFIX = 'stars.';
const NOTHING: SyncResponse = { profiles: [], stars: {}, skills: [], treats: null };

/** 128 random bits. Not crypto.randomUUID: that is missing when an iPad opens the dev server over plain http. */
function newUid(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** What database version 2 adds to an attempt: new ones get it here, older ones in the upgrade. */
export function withSyncFields<T extends NewAttempt>(a: T): T & Pick<Attempt, 'uid' | 'synced'> {
  return { ...a, uid: newUid(), synced: 0 };
}

class WallEDB extends Dexie {
  attempts!: Table<Attempt, number>;
  skills!: Table<SkillState, [string, string]>;
  kv!: Table<KV, string>;

  constructor() {
    super('wall-e');
    this.version(1).stores({
      attempts: '++id, childId, skillId, ts',
      skills: '[childId+skillId]',
      kv: 'key',
    });
    this.version(2)
      .stores({ attempts: '++id, childId, skillId, ts, uid, synced' })
      .upgrade((tx) =>
        tx
          .table<NewAttempt>('attempts')
          .toCollection()
          .modify((a) => void Object.assign(a, withSyncFields(a))),
      );
  }
}

class Store {
  private db: WallEDB | null = null;
  private memAttempts: Attempt[] = [];
  private memSkills = new Map<string, SkillState>();
  private memKv = new Map<string, unknown>();
  private opening: Promise<void> | null = null;

  /** Opened on first use: the progress page shares this code but keeps nothing here. */
  private get ready(): Promise<void> {
    return (this.opening ??= this.open());
  }

  private async open(): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    try {
      const db = new WallEDB();
      await db.open();
      this.db = db;
      // Ask the browser not to evict our data under storage pressure.
      void navigator.storage?.persist?.();
    } catch {
      this.db = null;
    }
  }

  /**
   * Runs the work as one transaction: all of it lands or none of it, and nothing
   * else writes in between. The in-memory copy has no such guarantee, and only
   * lasts for the session.
   */
  async atomic<T>(work: () => Promise<T>): Promise<T> {
    await this.ready;
    const db = this.db;
    // Dexie keeps the transaction open across awaits only for a function that is itself async.
    return db ? db.transaction('rw', db.attempts, db.skills, db.kv, async () => work()) : work();
  }

  async addAttempt(a: NewAttempt): Promise<void> {
    await this.ready;
    const attempt = withSyncFields(a);
    if (this.db) await this.db.attempts.add(attempt);
    else this.memAttempts.push(attempt);
  }

  async getSkill(childId: string, skillId: string): Promise<SkillState | undefined> {
    await this.ready;
    if (this.db) return this.db.skills.get([childId, skillId]);
    return this.memSkills.get(`${childId}/${skillId}`);
  }

  async putSkill(s: SkillState): Promise<void> {
    await this.ready;
    if (this.db) await this.db.skills.put(s);
    else this.memSkills.set(`${s.childId}/${s.skillId}`, s);
  }

  async allSkills(): Promise<SkillState[]> {
    await this.ready;
    if (this.db) return this.db.skills.toArray();
    return [...this.memSkills.values()];
  }

  async allAttempts(): Promise<Attempt[]> {
    await this.ready;
    if (this.db) return this.db.attempts.toArray();
    return [...this.memAttempts];
  }

  async get<T>(key: string, fallback: T): Promise<T> {
    await this.ready;
    if (this.db) {
      const row = await this.db.kv.get(key);
      return row ? (row.value as T) : fallback;
    }
    return this.memKv.has(key) ? (this.memKv.get(key) as T) : fallback;
  }

  async set(key: string, value: unknown): Promise<void> {
    await this.ready;
    if (this.db) await this.db.kv.put({ key, value });
    else this.memKv.set(key, value);
  }

  private async remove(keys: string[]): Promise<void> {
    await this.ready;
    if (this.db) await this.db.kv.bulkDelete(keys);
    else for (const key of keys) this.memKv.delete(key);
  }

  private async allKv(): Promise<KV[]> {
    await this.ready;
    if (this.db) return this.db.kv.toArray();
    return [...this.memKv].map(([key, value]) => ({ key, value }));
  }

  /** The oldest attempts the sync service does not have yet. */
  async unsyncedAttempts(limit: number): Promise<Attempt[]> {
    await this.ready;
    if (this.db) return this.db.attempts.where('synced').equals(0).limit(limit).toArray();
    return this.memAttempts.filter((a) => a.synced === 0).slice(0, limit);
  }

  async markSynced(uids: string[]): Promise<void> {
    await this.ready;
    if (this.db) {
      await this.db.attempts.where('uid').anyOf(uids).modify({ synced: 1 });
      return;
    }
    const sent = new Set(uids);
    for (const a of this.memAttempts) if (sent.has(a.uid)) a.synced = 1;
  }

  private async treatsRecord(): Promise<WireTreats | null> {
    const items = await this.get<WireTreats['items']>(TREATS, {});
    // Treats written before sync existed have no time. 1 loses to any real write, but not to nothing at all.
    const updatedAt = await this.get(TREATS_AT, Object.keys(items).length > 0 ? 1 : 0);
    return updatedAt > 0 ? { items, updatedAt } : null;
  }

  /** Every player with their stars and skills, and the treats: what devices share, apart from the attempts. */
  async familyState(): Promise<SyncResponse> {
    const stars: WireStars = {};
    for (const { key, value } of await this.allKv()) {
      if (key.startsWith(STARS_PREFIX)) stars[key.slice(STARS_PREFIX.length)] = value as WireStars[string];
    }
    const profiles = await this.get<WireProfile[]>('profiles', []);
    return {
      // Players made before joining existed have no mergedInto.
      profiles: profiles.map((p) => ({ ...p, mergedInto: p.mergedInto ?? null })),
      stars,
      skills: await this.allSkills(),
      treats: await this.treatsRecord(),
    };
  }

  /** A player made or changed here goes with the next sync. Call it in the atomic() that makes the change. */
  async sendPlayer(id: string): Promise<void> {
    const waiting = await this.get<string[]>(UNSENT_PLAYERS, []);
    if (!waiting.includes(id)) await this.set(UNSENT_PLAYERS, [...waiting, id]);
  }

  /** What a sync sends: familyState, but only the players there is something to say about. */
  async outgoing(): Promise<SyncResponse> {
    return this.atomic(async () => {
      const waiting = new Set(await this.get<string[]>(UNSENT_PLAYERS, []));
      const state = await this.familyState();
      return { ...state, profiles: state.profiles.filter((p) => waiting.has(p.id)) };
    });
  }

  /**
   * Notes which players still have to be sent, now that a sync which sent these
   * is answered, and returns whether another should follow at once. Call it in
   * the atomic() that folds the answer in, and before that.
   */
  async playersAnswered(sent: WireProfile[], answer: WireProfile[]): Promise<boolean> {
    const before = await this.get<string[]>(UNSENT_PLAYERS, []);
    const { profiles } = await this.familyState();
    const { waiting, more } = stillToSend(before, sent, profiles, answer);
    if (waiting.join() !== before.join()) await this.set(UNSENT_PLAYERS, waiting);
    return more;
  }

  /**
   * Folds in what the sync service sent for a family code, and returns whether
   * anything here changed. Does nothing if this device no longer has that code:
   * a parent may have erased everything while the request was on its way.
   */
  async mergeFromServer(code: string, server: SyncResponse): Promise<boolean> {
    return this.atomic(async () => ((await this.get(FAMILY_CODE, '')) === code ? this.merge(server) : false));
  }

  /** Moves whatever is still under joined players to who they are now. Returns whether anything here changed. */
  async foldJoined(): Promise<boolean> {
    return this.atomic(() => this.merge(NOTHING));
  }

  /** Only inside atomic(). */
  private async merge(server: SyncResponse): Promise<boolean> {
    const waiting = new Set(await this.get<string[]>(UNSENT_PLAYERS, []));
    const { merged, changed } = mergeFamily(await this.familyState(), server, waiting);
    if (changed) {
      await this.set('profiles', merged.profiles);
      for (const [childId, levels] of Object.entries(merged.stars)) await this.set(STARS_PREFIX + childId, levels);
      for (const s of merged.skills) await this.putSkill(s);
      if (merged.treats) {
        await this.set(TREATS, merged.treats.items);
        await this.set(TREATS_AT, merged.treats.updatedAt);
      }
    }
    await this.clearJoined(joinedPlayers(merged.profiles));
    return changed;
  }

  /** What joined players had is saved under who they are now; this moves their attempts there and removes the rest. */
  private async clearJoined(joined: Map<string, string>): Promise<void> {
    if (joined.size === 0) return;
    const ids = [...joined.keys()];
    const move = (a: Attempt) => void (a.childId = joined.get(a.childId) ?? a.childId);
    for (const [id, now] of joined) {
      const theirs = await this.get<Kept | null>(GAMES_PREFIX + id, null);
      if (!theirs) continue;
      const mine = await this.get<Kept | null>(GAMES_PREFIX + now, null);
      await this.set(GAMES_PREFIX + now, mine ? mergeKept(mine, theirs) : theirs);
    }
    await this.remove(ids.flatMap((id) => [STARS_PREFIX + id, GAMES_PREFIX + id]));
    if (this.db) {
      await this.db.skills.filter((s) => joined.has(s.childId)).delete();
      await this.db.attempts.where('childId').anyOf(ids).modify(move);
      return;
    }
    for (const [key, s] of this.memSkills) if (joined.has(s.childId)) this.memSkills.delete(key);
    this.memAttempts.forEach(move);
  }

  /**
   * Lets go of a family code whose online copy is gone. All progress stays, and
   * every attempt counts as unsent again: a code made later starts with none.
   */
  async unlink(code: string): Promise<void> {
    await this.atomic(async () => {
      if ((await this.get(FAMILY_CODE, '')) !== code) return;
      await this.remove([FAMILY_CODE, LAST_SYNC]);
      if (this.db) await this.db.attempts.where('synced').equals(1).modify({ synced: 0 });
      else for (const a of this.memAttempts) a.synced = 0;
    });
  }

  /**
   * Everything, as one JSON-safe object, for the parent page's backup. Leaves
   * out the family code: backup files get passed around.
   */
  async exportAll(): Promise<Record<string, unknown>> {
    const kv: Record<string, unknown> = {};
    for (const { key, value } of await this.allKv()) if (key !== FAMILY_CODE) kv[key] = value;
    return {
      app: 'wall-e',
      version: 1,
      exportedAt: new Date().toISOString(),
      skills: await this.allSkills(),
      attempts: await this.allAttempts(),
      kv,
    };
  }

  async resetAll(): Promise<void> {
    await this.atomic(async () => {
      if (this.db) await Promise.all([this.db.attempts.clear(), this.db.skills.clear(), this.db.kv.clear()]);
    });
    this.memAttempts = [];
    this.memSkills.clear();
    this.memKv.clear();
  }
}

export const store = new Store();

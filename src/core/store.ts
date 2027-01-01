import Dexie, { type Table } from 'dexie';
import { mergeFamily } from './merge';
import type { SyncResponse, WireStars, WireTreats } from './syncContract';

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
/** kv keys of the family treats and of the time a parent last changed them. */
export const TREATS = 'treats';
export const TREATS_AT = 'treatsAt';
const STARS_PREFIX = 'stars.';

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
    return db ? db.transaction('rw', db.attempts, db.skills, db.kv, work) : work();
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
    return {
      profiles: await this.get('profiles', []),
      stars,
      skills: await this.allSkills(),
      treats: await this.treatsRecord(),
    };
  }

  /**
   * Folds in what the sync service sent for a family code, and returns whether
   * anything here changed. Does nothing if this device no longer has that code:
   * a parent may have erased everything while the request was on its way.
   */
  async mergeFromServer(code: string, server: SyncResponse): Promise<boolean> {
    return this.atomic(async () => {
      if ((await this.get(FAMILY_CODE, '')) !== code) return false;
      const { merged, changed } = mergeFamily(await this.familyState(), server);
      if (!changed) return false;
      await this.set('profiles', merged.profiles);
      for (const [childId, levels] of Object.entries(merged.stars)) await this.set(STARS_PREFIX + childId, levels);
      for (const s of merged.skills) await this.putSkill(s);
      if (merged.treats) {
        await this.set(TREATS, merged.treats.items);
        await this.set(TREATS_AT, merged.treats.updatedAt);
      }
      return true;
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

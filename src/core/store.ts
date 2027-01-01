import Dexie, { type Table } from 'dexie';

/**
 * Local-first storage. Everything lives in IndexedDB on the device.
 * If IndexedDB is unavailable (private mode, tests), an in-memory copy is
 * used so the games still run; progress then lasts only for the session.
 */

export interface Attempt {
  id?: number;
  childId: string;
  skillId: string;
  itemKey: string;
  correct: boolean;
  firstTry: boolean;
  responseMs: number;
  gameId: string;
  ts: number;
}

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
  }
}

class Store {
  private db: WallEDB | null = null;
  private memAttempts: Attempt[] = [];
  private memSkills = new Map<string, SkillState>();
  private memKv = new Map<string, unknown>();
  private ready: Promise<void>;

  constructor() {
    this.ready = this.open();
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

  async addAttempt(a: Attempt): Promise<void> {
    await this.ready;
    if (this.db) await this.db.attempts.add(a);
    else this.memAttempts.push(a);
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

  /** Everything, as one JSON-safe object, for the parent page's backup. */
  async exportAll(): Promise<Record<string, unknown>> {
    await this.ready;
    const kv: Record<string, unknown> = {};
    if (this.db) for (const row of await this.db.kv.toArray()) kv[row.key] = row.value;
    else for (const [k, v] of this.memKv) kv[k] = v;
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
    await this.ready;
    if (this.db) {
      await Promise.all([this.db.attempts.clear(), this.db.skills.clear(), this.db.kv.clear()]);
    }
    this.memAttempts = [];
    this.memSkills.clear();
    this.memKv.clear();
  }
}

export const store = new Store();

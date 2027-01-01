import { FAMILY_CODE, store } from './store';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  MAX_ATTEMPTS_PER_SYNC,
  isFamilyCode,
  normaliseCode,
  type ProgressResponse,
  type SyncRequest,
  type SyncResponse,
} from './syncContract';

/**
 * Keeps a family's devices in step through the sync service. Play never waits
 * for it: the device's own copy is the one the games use, and whatever could
 * not be sent goes with the next sync.
 */

const PROD_URL = 'https://wall-e-sync.payal-8221.workers.dev';
/** Not wrangler's usual 8787: another project's server there would be sent the family code. */
const DEV_URL = 'http://localhost:8797';
const TIMEOUT_MS = 10_000;
const LAST_SYNC = 'lastSync';

/** 'bad-code' is a typing mistake; 'unknown' is a well-formed code no family has. */
export type LinkResult = 'ok' | 'bad-code' | 'unknown' | 'unreachable';

export const familyCode = (): Promise<string | null> => store.get<string | null>(FAMILY_CODE, null);

/** When everything here last reached the sync service, or null if it never did. */
export const lastSyncAt = (): Promise<number | null> => store.get<number | null>(LAST_SYNC, null);

const isOffline = (): boolean => navigator.onLine === false;

/** Anything served from localhost (dev, previews, tests) talks to a local Worker, never to real data. */
function call(path: string, code: string, init?: RequestInit): Promise<Response> {
  const base = location.hostname === 'localhost' ? DEV_URL : PROD_URL;
  // Not AbortSignal.timeout: iPads that stop at iPadOS 15 do not have it, and would never sync.
  const tooSlow = new AbortController();
  setTimeout(() => tooSlow.abort(), TIMEOUT_MS);
  return fetch(base + path, {
    ...init,
    headers: { Authorization: `Bearer ${code}`, 'Content-Type': 'application/json' },
    signal: tooSlow.signal,
  });
}

async function postSync(code: string, body: SyncRequest): Promise<SyncResponse> {
  const res = await call('/v1/sync', code, { method: 'POST', body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Sync answered ${res.status}`);
  return (await res.json()) as SyncResponse;
}

/** The family's progress, or null if no family has this code. Throws if the service cannot be reached. */
export async function fetchProgress(code: string): Promise<ProgressResponse | null> {
  const res = await call('/v1/progress', code);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Progress answered ${res.status}`);
  return (await res.json()) as ProgressResponse;
}

let running: Promise<boolean> | null = null;
let again = false;

/**
 * Sends what is new and folds in what the family's other devices did. Returns
 * whether anything on this device changed. Never throws. One run at a time:
 * a call during a run is answered by one more run, so nothing just earned is missed.
 */
export function syncNow(): Promise<boolean> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    let changed = false;
    do {
      again = false;
      if (await syncOnce()) changed = true;
    } while (again);
    running = null;
    return changed;
  })();
  return running;
}

async function syncOnce(): Promise<boolean> {
  let changed = false;
  try {
    const code = await familyCode();
    if (!code || isOffline()) return false;
    let sent: number;
    do {
      const batch = await store.unsyncedAttempts(MAX_ATTEMPTS_PER_SYNC);
      const attempts = batch.map(({ id, synced, ...attempt }) => attempt);
      const server = await postSync(code, { ...(await store.familyState()), attempts });
      // Erased while the request was on its way: the answer belongs to nobody here.
      if ((await familyCode()) !== code) return changed;
      await store.markSynced(attempts.map((a) => a.uid));
      if (await store.mergeFromServer(code, server)) changed = true;
      sent = attempts.length;
    } while (sent === MAX_ATTEMPTS_PER_SYNC);
    await store.set(LAST_SYNC, Date.now());
  } catch {
    // Offline, too slow, or a fault at the service. Unsent attempts stay unsynced and go next time.
  }
  return changed;
}

export function randomCode(): string {
  // Bytes past the last whole multiple of the alphabet are skipped: folding
  // them in would make the first few letters likelier than the rest.
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let code = '';
  while (code.length < CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < limit) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return code;
}

/**
 * Starts a family with this device in it. The code is kept only once the
 * service has the family, so a code shown to a parent always works elsewhere.
 */
export async function makeFamilyCode(): Promise<LinkResult> {
  if (isOffline()) return 'unreachable';
  const code = randomCode();
  try {
    await postSync(code, { ...(await store.familyState()), attempts: [] });
  } catch {
    return 'unreachable';
  }
  await store.set(FAMILY_CODE, code);
  await syncNow();
  return 'ok';
}

/** Links this device to a family made on another one. */
export async function joinFamily(raw: string): Promise<LinkResult> {
  const code = normaliseCode(raw);
  if (!isFamilyCode(code)) return 'bad-code';
  if (isOffline()) return 'unreachable';
  let family: ProgressResponse | null;
  try {
    // Look before syncing: a sync with a mistyped code would quietly start a new family.
    family = await fetchProgress(code);
  } catch {
    return 'unreachable';
  }
  if (!family) return 'unknown';
  await store.set(FAMILY_CODE, code);
  // The players are here from now on, even if the sync that follows fails.
  await store.mergeFromServer(code, family);
  await syncNow();
  return 'ok';
}

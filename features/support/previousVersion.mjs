/**
 * Progress as the version before sync left it on a device: database version 1,
 * with no uid or synced on an attempt. Only the raw browser APIs are used, so
 * today's code has no part in making it.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export function previousProgress(now = Date.now()) {
  const childId = 'pmf2k7x1qa';
  const played = now - 2 * DAY;
  const results = [true, true, false, true, true, true, true, true, false, true, true, true];
  const attempts = results.map((correct, i) => ({
    id: i + 1,
    childId,
    skillId: 'bonds-5',
    itemKey: `5:${(i % 4) + 1}`,
    correct,
    firstTry: results[i - 1] !== false,
    responseMs: 2100 + i * 130,
    gameId: 'make10',
    ts: played + i * 9_000,
  }));
  const firstTries = attempts.filter((a) => a.firstTry);
  return {
    attempts,
    skills: [
      {
        childId,
        skillId: 'bonds-5',
        theta: 948.25,
        attempts: firstTries.length,
        lastSeen: firstTries.at(-1).ts,
        nextReview: null,
        reviewStep: 0,
        state: 'practising',
        recent: firstTries.slice(-10).map((a) => (a.correct ? 1 : 0)),
      },
    ],
    kv: [
      { key: 'profiles', value: [{ id: childId, tag: 'Nova', age: 6, avatar: 4, createdAt: played - 5 * MINUTE }] },
      { key: `stars.${childId}`, value: { 'make10:1': 2, 'make10:2': 1 } },
    ],
    activeProfile: childId,
  };
}

/** Runs in the browser, on any page of the game's origin except the game itself. */
export function writePreviousProgress({ attempts, skills, kv, activeProfile }) {
  localStorage.setItem('wall-e.activeProfile', activeProfile);
  return new Promise((resolve, reject) => {
    // Dexie multiplies its version numbers by ten.
    const opening = indexedDB.open('wall-e', 10);
    opening.onerror = () => reject(opening.error);
    opening.onupgradeneeded = () => {
      const db = opening.result;
      const attemptRows = db.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true });
      for (const index of ['childId', 'skillId', 'ts']) attemptRows.createIndex(index, index);
      const skillRows = db.createObjectStore('skills', { keyPath: ['childId', 'skillId'] });
      const kvRows = db.createObjectStore('kv', { keyPath: 'key' });
      for (const row of attempts) attemptRows.add(row);
      for (const row of skills) skillRows.add(row);
      for (const row of kv) kvRows.add(row);
    };
    opening.onsuccess = () => {
      opening.result.close();
      resolve();
    };
  });
}

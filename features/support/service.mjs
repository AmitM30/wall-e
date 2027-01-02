import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { CODE_ALPHABET, CODE_LENGTH } from '../../src/core/syncContract.ts';

/** What every scenario needs to talk to the sync service directly. */

export const newCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

export const bearer = (code) => ({ Authorization: `Bearer ${code}` });

/**
 * Where the game under test looks for the sync service. 8797 is DEV_URL in src/core/sync.ts. With
 * BDD_PORT set, two copies of the repo can run their scenarios at the same time.
 */
export const SYNC_PORT = Number(process.env.BDD_PORT ?? 8797);

/**
 * The service limits requests by address, and a request may say where it comes from only here: in
 * production Cloudflare writes this header itself. Each scenario calls from its own, so that one
 * cannot use up another's.
 */
export const randomAddress = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
export const fromAddress = (address) => ({ 'CF-Connecting-IP': address });

/** The test's own look at what is stored. From a new address each time: it is not part of the family's play. */
export const askProgress = (url, code) =>
  fetch(`${url}/v1/progress`, { headers: { ...bearer(code), ...fromAddress(randomAddress()) } });

/**
 * Sends requests from one address until one is answered with 429. Returns that answer and how many
 * were let through before it. Twice the limit fits in here, because the count starts again each minute.
 */
export async function sendUntilRefused(url, address, code) {
  for (let served = 0; served <= 130; served++) {
    const answer = await fetch(`${url}/v1/progress`, {
      headers: { ...bearer(code), ...fromAddress(address), Origin: 'https://amitm30.github.io' },
    });
    if (answer.status === 429) return { answer, served };
    await answer.arrayBuffer();
  }
  assert.fail('No request was refused');
}

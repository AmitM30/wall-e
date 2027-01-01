import { randomInt } from 'node:crypto';
import { CODE_ALPHABET, CODE_LENGTH } from '../../src/core/syncContract.ts';

/** What every scenario needs to talk to the sync service directly. */

export const newCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

export const bearer = (code) => ({ Authorization: `Bearer ${code}` });

export const askProgress = (url, code) => fetch(`${url}/v1/progress`, { headers: bearer(code) });

import {
  isFamilyCode,
  MAX_BODY_BYTES,
  normaliseCode,
  type ProgressResponse,
  type SyncResponse,
} from '../../src/core/syncContract';
import { callerOf } from './caller';
import { deleteFamily, mergeFamily, readProgress } from './db';
import { cleanSyncRequest } from './validate';

/**
 * The sync service: folds what each device knows into one family record.
 * The family code is the only credential. It is hashed on arrival and is
 * never stored, logged or sent back.
 */

interface Env {
  DB: D1Database;
  LIMITER: RateLimit;
}

const SITE_ORIGIN = 'https://amitm30.github.io';
const UNKNOWN = 'No family has this code';
const DELETED = 'The online copy of this family was deleted';

/** An answer the caller can act on. Anything else that is thrown is a 500. */
class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const allowed = origin !== null && isAllowedOrigin(origin);
    let response: Response;
    try {
      if (origin !== null && !allowed) throw new HttpError(403, 'This website may not use the sync service');
      response = await route(request, env);
    } catch (e) {
      if (e instanceof HttpError) {
        response = Response.json({ error: e.message }, { status: e.status, headers: e.headers });
      } else {
        console.error(e);
        response = Response.json({ error: 'Something went wrong' }, { status: 500 });
      }
    }
    // Set here, once, so that errors carry them too: without these headers the
    // game cannot tell "wrong code" from "offline".
    response.headers.set('Vary', 'Origin');
    response.headers.set('Cache-Control', 'no-store');
    if (allowed) response.headers.set('Access-Control-Allow-Origin', origin);
    return response;
  },
} satisfies ExportedHandler<Env>;

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  const isSync = pathname === '/v1/sync';
  const isProgress = pathname === '/v1/progress';
  const isFamily = pathname === '/v1/family';

  if (request.method === 'OPTIONS' && (isSync || isProgress || isFamily)) {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Methods': 'GET, POST, DELETE',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '86400',
      },
    });
  }
  // Before the code is looked at and before any SQL, so that guessing codes is limited too.
  if (request.method !== 'OPTIONS' && pathname.startsWith('/v1/')) await limit(request, env);
  if (request.method === 'POST' && isSync) {
    const familyId = await authenticate(request);
    const clean = cleanSyncRequest(await readJsonObject(request));
    const merged = await mergeFamily(env.DB, familyId, clean);
    if (merged === 'deleted') throw new HttpError(410, DELETED);
    return Response.json(merged satisfies SyncResponse);
  }
  if (request.method === 'GET' && isProgress) {
    const progress = await readProgress(env.DB, await authenticate(request));
    if (progress === 'deleted') throw new HttpError(410, DELETED);
    if (!progress) throw new HttpError(404, UNKNOWN);
    return Response.json(progress satisfies ProgressResponse);
  }
  if (request.method === 'DELETE' && isFamily) {
    if (!(await deleteFamily(env.DB, await authenticate(request)))) throw new HttpError(404, UNKNOWN);
    return new Response(null, { status: 204 });
  }
  throw new HttpError(404, 'Not found');
}

/**
 * Counted by where the request comes from. A family shares one address, and its play stays far
 * below the limit (see worker/wrangler.jsonc).
 */
async function limit(request: Request, env: Env): Promise<void> {
  let success = true;
  try {
    ({ success } = await env.LIMITER.limit({ key: callerOf(request.headers.get('CF-Connecting-IP')) }));
  } catch (e) {
    // Without the limit the service still works. Without the service no family can sync.
    console.error(e);
  }
  if (!success) throw new HttpError(429, 'Too many requests. Try again in a minute', { 'Retry-After': '60' });
}

/** The live site, or a dev server on this machine. Parsed, so "localhost.evil.com" fails. */
function isAllowedOrigin(origin: string): boolean {
  if (origin === SITE_ORIGIN) return true;
  if (!URL.canParse(origin)) return false;
  const url = new URL(origin);
  return url.protocol === 'http:' && url.hostname === 'localhost' && url.origin === origin;
}

/** Turns the family code into the family id: its SHA-256, in hex. */
async function authenticate(request: Request): Promise<string> {
  const bearer = /^Bearer (.+)$/i.exec(request.headers.get('Authorization') ?? '');
  const code = normaliseCode(bearer?.[1] ?? '');
  if (!isFamilyCode(code)) throw new HttpError(401, 'A valid family code is needed');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = JSON.parse(await readText(request));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'The body is not JSON');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'The body is not a JSON object');
  }
  return body as Record<string, unknown>;
}

/** Counts the bytes as they arrive: Content-Length can be missing or wrong. */
async function readText(request: Request): Promise<string> {
  const tooBig = new HttpError(413, `The body is over ${MAX_BODY_BYTES} bytes`);
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) throw tooBig;
  if (!request.body) return '';
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  for await (const chunk of request.body as ReadableStream<Uint8Array>) {
    bytes += chunk.byteLength;
    if (bytes > MAX_BODY_BYTES) throw tooBig;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

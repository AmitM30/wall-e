/**
 * What travels between the game and the sync Worker. Both sides import this
 * file, so it stays pure: types, limits and the rules for what people type.
 *
 * Every request carries the family code as "Authorization: Bearer <code>".
 * DELETE /v1/family removes the online copy and has no body either way: 204,
 * also when repeated, or 404 when the code is unknown.
 */

export interface WireProfile {
  id: string;
  tag: string;
  age: number;
  avatar: number;
  createdAt: number;
  /**
   * Set once a parent said this player is the same child as an older one: the
   * older one's id. Such a player is kept only to point there, and never shown.
   */
  mergedInto: string | null;
}

/** Best stars per level, per child: { childId: { levelKey: 0..3 } }. */
export type WireStars = Record<string, Record<string, number>>;

export interface WireSkill {
  childId: string;
  skillId: string;
  theta: number;
  attempts: number;
  lastSeen: number;
  nextReview: number | null;
  reviewStep: number;
  state: 'new' | 'practising' | 'mastered';
  recent: number[];
}

export interface WireAttempt {
  /** Made on the device that recorded it, so a resend is never counted twice. */
  uid: string;
  childId: string;
  skillId: string;
  itemKey: string;
  correct: boolean;
  firstTry: boolean;
  responseMs: number;
  gameId: string;
  ts: number;
}

/**
 * The family's treats, one per Moon Base building, as one record: the newest
 * write wins whole. No items is a real state too, a parent who cleared them all.
 */
export interface WireTreats {
  items: Record<string, { text: string; given: boolean }>;
  updatedAt: number;
}

/** POST /v1/sync. An unknown family code starts a new family; 410 once its online copy was deleted. */
export interface SyncRequest {
  profiles: WireProfile[];
  stars: WireStars;
  skills: WireSkill[];
  /** null if this device never had any, which changes nothing for the family. */
  treats: WireTreats | null;
  /** Only the attempts this device has not sent before. */
  attempts: WireAttempt[];
}

/** The family's merged state after the request was folded in, with nothing left under joined players. */
export interface SyncResponse {
  profiles: WireProfile[];
  stars: WireStars;
  skills: WireSkill[];
  treats: WireTreats | null;
}

/** GET /v1/progress. 404 when the family code is unknown, 410 once its online copy was deleted. */
export interface ProgressResponse extends SyncResponse {
  /** The last PROGRESS_DAYS days, trimmed to what the progress page needs. */
  attempts: {
    childId: string;
    ts: number;
    responseMs: number;
    /** A service older than the page sends neither of these two. */
    gameId?: string;
    itemKey?: string;
  }[];
}

export const MAX_BODY_BYTES = 256 * 1024;
/** Keeps a full request well under MAX_BODY_BYTES; the rest goes in the next one. */
export const MAX_ATTEMPTS_PER_SYNC = 500;
export const PROGRESS_DAYS = 30;

export const TREAT_MAX = 40;

/** The one rule for a treat's text, for the parent page and the service alike. */
export function cleanTreat(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, TREAT_MAX);
}

/** No 0/O, 1/I/L: a parent reads this code off one screen and types it on another. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;

/** Accepts what people really type: lower case, spaces, a dash in the middle. */
export function normaliseCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isFamilyCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));
}

/** ABCD-EFGH, for showing on screen. */
export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
